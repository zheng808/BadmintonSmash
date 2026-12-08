import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import * as path from 'node:path';
import { PROJECT_ROOT, type SmashConfig } from './config';

export interface WebStackProps extends StackProps {
  config: SmashConfig;
}

/**
 * Static hosting for the web build: private S3 bucket behind CloudFront with SPA fallback, plus a
 * small Lambda behind `/e/*` that serves the same index.html with per-event Open Graph tags so a
 * shared link previews as the session (title, time, venue, spots left) in WeChat and friends.
 */
export class WebStack extends Stack {
  readonly bucket: s3.Bucket;
  readonly distribution: cloudfront.Distribution;
  readonly shareFunction: NodejsFunction;
  /** https URL of the web app (custom domain when configured, else the CloudFront domain). */
  readonly webUrl: string;

  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);
    const { config } = props;
    const isProd = config.env === 'prod';

    this.bucket = new s3.Bucket(this, 'WebBucket', {
      bucketName: `smash-${config.env}-web-${this.account}-${this.region}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    const certificate = this.resolveCertificate(config);

    const responseHeaders = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      securityHeadersBehavior: {
        strictTransportSecurity: { accessControlMaxAge: Duration.days(365), includeSubdomains: true, override: true },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: { referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN, override: true },
      },
    });

    // --- Share page (/e/<id>) -----------------------------------------------------------------
    this.shareFunction = this.createShareFunction(config);
    const shareUrl = this.shareFunction.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE });
    // CloudFront replaces Host with the origin's own host name; stash the viewer's so the Lambda can
    // build absolute og:url / og:image values without referencing the distribution (which would be circular).
    // With a custom domain, every other host name (the raw CloudFront domain, www) is redirected to
    // the canonical origin: the API's CORS list and the Cognito callbacks only contain the canonical
    // URL, so a page served from the old address would load but fail every API call.
    const redirectSnippet = config.domain
      ? `var host = r.headers.host && r.headers.host.value; if (host && host !== '${config.domain}') { var qs = ''; var keys = Object.keys(r.querystring || {}); if (keys.length) { var parts = []; for (var i = 0; i < keys.length; i++) { parts.push(encodeURIComponent(keys[i]) + '=' + encodeURIComponent(r.querystring[keys[i]].value)); } qs = '?' + parts.join('&'); } return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: 'https://${config.domain}' + r.uri + qs }, 'cache-control': { value: 'max-age=300' } } }; } `
      : '';
    const viewerHost = new cloudfront.Function(this, 'ViewerHost', {
      functionName: `smash-${config.env}-viewer-host`,
      comment: 'Canonical-host redirect, then copies the viewer Host header to x-forwarded-host for the share page Lambda',
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        `function handler(event) { var r = event.request; ${redirectSnippet}r.headers['x-forwarded-host'] = { value: r.headers.host.value }; return r; }`,
      ),
    });
    const canonicalRedirect = config.domain
      ? new cloudfront.Function(this, 'CanonicalRedirect', {
          functionName: `smash-${config.env}-canonical-redirect`,
          comment: `Redirects any host other than ${config.domain} to the canonical origin`,
          runtime: cloudfront.FunctionRuntime.JS_2_0,
          code: cloudfront.FunctionCode.fromInline(`function handler(event) { var r = event.request; ${redirectSnippet}return r; }`),
        })
      : undefined;
    const shareCache = new cloudfront.CachePolicy(this, 'ShareCache', {
      cachePolicyName: `smash-${config.env}-share`,
      comment: 'Share page: short TTL so spots-left stays fresh; keyed on path only',
      minTtl: Duration.seconds(0),
      defaultTtl: Duration.seconds(60),
      maxTtl: Duration.minutes(5),
      enableAcceptEncodingGzip: true,
      enableAcceptEncodingBrotli: true,
      queryStringBehavior: cloudfront.CacheQueryStringBehavior.none(),
      headerBehavior: cloudfront.CacheHeaderBehavior.none(),
      cookieBehavior: cloudfront.CacheCookieBehavior.none(),
    });
    const shareOriginRequest = new cloudfront.OriginRequestPolicy(this, 'ShareOriginRequest', {
      originRequestPolicyName: `smash-${config.env}-share`,
      headerBehavior: cloudfront.OriginRequestHeaderBehavior.allowList('x-forwarded-host'),
      queryStringBehavior: cloudfront.OriginRequestQueryStringBehavior.none(),
      cookieBehavior: cloudfront.OriginRequestCookieBehavior.none(),
    });

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `BadmintonSmash web (${config.env})`,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
        responseHeadersPolicy: responseHeaders,
        ...(canonicalRedirect
          ? { functionAssociations: [{ function: canonicalRedirect, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }] }
          : {}),
      },
      additionalBehaviors: {
        '/e/*': {
          origin: new origins.FunctionUrlOrigin(shareUrl),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
          cachePolicy: shareCache,
          originRequestPolicy: shareOriginRequest,
          compress: true,
          responseHeadersPolicy: responseHeaders,
          functionAssociations: [{ function: viewerHost, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
        },
      },
      defaultRootObject: 'index.html',
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: Duration.minutes(5) },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: Duration.minutes(5) },
      ],
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      ...(config.domain && certificate
        ? { domainNames: [config.domain, ...config.additionalDomains], certificate, minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021 }
        : {}),
    });

    if (config.domain && config.hostedZoneId && config.hostedZoneName) {
      const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
        hostedZoneId: config.hostedZoneId,
        zoneName: config.hostedZoneName,
      });
      const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(this.distribution));
      new route53.ARecord(this, 'AliasA', { zone, recordName: config.domain, target });
      new route53.AaaaRecord(this, 'AliasAAAA', { zone, recordName: config.domain, target });
      config.additionalDomains.forEach((name, i) => {
        new route53.ARecord(this, `AliasA${i}`, { zone, recordName: name, target });
        new route53.AaaaRecord(this, `AliasAAAA${i}`, { zone, recordName: name, target });
      });
    }

    this.webUrl = config.domain ? `https://${config.domain}` : `https://${this.distribution.distributionDomainName}`;
    // Persistence and Backend imported the distribution domain name while webUrl was derived from it.
    // Keep that export alive permanently so switching to (or away from) a custom domain never leaves
    // the other stacks importing a value this stack no longer exports (CloudFormation refuses the update).
    this.exportValue(this.distribution.distributionDomainName);

    new CfnOutput(this, 'WebBucketName', { value: this.bucket.bucketName });
    new CfnOutput(this, 'DistributionId', { value: this.distribution.distributionId });
    new CfnOutput(this, 'WebUrl', { value: this.webUrl });
    new CfnOutput(this, 'ShareFunctionName', { value: this.shareFunction.functionName });
  }

  /**
   * Reads the event straight from the table (by its conventional name, so this stack does not
   * depend on the Persistence stack, which already depends on this one for the web URL) and the
   * SPA shell from the web bucket.
   */
  private createShareFunction(config: SmashConfig): NodejsFunction {
    const isDev = config.env === 'dev';
    const functionName = `Smash-${config.env}-share`;
    const tableName = config.tableName ?? `smash-${config.env}`;
    const table = dynamodb.Table.fromTableName(this, 'EventsTable', tableName);
    const logGroup = new logs.LogGroup(this, 'ShareLogGroup', {
      logGroupName: `/aws/lambda/${functionName}`,
      retention: logs.RetentionDays.ONE_MONTH,
    });
    const fn = new NodejsFunction(this, 'ShareFunction', {
      functionName,
      entry: path.join(config.apiEntryDir, 'share.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(5),
      logGroup,
      projectRoot: PROJECT_ROOT,
      depsLockFilePath: path.join(PROJECT_ROOT, 'package-lock.json'),
      environment: {
        NODE_OPTIONS: '--enable-source-maps',
        SMASH_ENV: config.env,
        TABLE_NAME: tableName,
        WEB_BUCKET: this.bucket.bucketName,
        ...(config.domain ? { APP_WEB_URL: `https://${config.domain}` } : {}),
      },
      bundling: {
        format: OutputFormat.ESM,
        target: 'node22',
        mainFields: ['module', 'main'],
        sourceMap: true,
        minify: !isDev,
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
    });
    this.bucket.grantRead(fn, 'index.html');
    table.grantReadData(fn);
    return fn;
  }

  /**
   * CloudFront certificates must live in us-east-1. When this stack is in us-east-1 we can create
   * one with DNS validation; otherwise the deployer passes `-c certificateArn=` for a certificate
   * they created in us-east-1.
   */
  private resolveCertificate(config: SmashConfig): acm.ICertificate | undefined {
    if (!config.domain) return undefined;
    if (config.certificateArn) {
      return acm.Certificate.fromCertificateArn(this, 'Certificate', config.certificateArn);
    }
    if (this.region === 'us-east-1' && config.hostedZoneId && config.hostedZoneName) {
      const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'CertZone', {
        hostedZoneId: config.hostedZoneId,
        zoneName: config.hostedZoneName,
      });
      return new acm.Certificate(this, 'Certificate', {
        domainName: config.domain,
        validation: acm.CertificateValidation.fromDns(zone),
      });
    }
    throw new Error(
      `Custom domain ${config.domain} needs -c certificateArn=<ACM certificate ARN in us-east-1> ` +
        '(or deploy the Web stack in us-east-1 with -c hostedZoneId= and -c hostedZoneName=).',
    );
  }
}
