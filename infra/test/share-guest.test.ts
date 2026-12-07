import { App, type Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../lib/app';

describe('guest sign-up route and share page (dev)', () => {
  let backend: Template;
  let web: Template;

  beforeAll(() => {
    const app = buildApp(
      new App({ context: { env: 'dev', region: 'us-west-2', apiEntryDir: 'test/stubs', senderEmail: 'noreply@example.com', githubRepo: 'zheng808/BadmintonSmash' } }),
    );
    const find = (name: string) => app.node.findChild(name) as Stack;
    backend = Template.fromStack(find('Smash-dev-Backend'));
    web = Template.fromStack(find('Smash-dev-Web'));
  });

  it('exposes POST /v1/public/guest without the JWT authorizer and throttles it separately', () => {
    backend.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: 'POST /v1/public/guest', AuthorizationType: 'NONE' });
    backend.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      RouteSettings: { 'POST /v1/public/guest': { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 10 } },
    });
  });

  it('lets the API create guests in the user pool', () => {
    backend.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Action: Match.arrayWith(['cognito-idp:AdminCreateUser', 'cognito-idp:AdminSetUserPassword']) }),
        ]),
      },
    });
  });

  it('routes /e/* through the share Lambda with a short cache and the viewer-host function', () => {
    web.hasResourceProperties('AWS::Lambda::Function', { FunctionName: 'Smash-dev-share', Runtime: 'nodejs22.x' });
    web.hasResourceProperties('AWS::Lambda::Url', { AuthType: 'NONE' });
    web.hasResourceProperties('AWS::CloudFront::Function', { Name: 'smash-dev-viewer-host' });
    web.hasResourceProperties('AWS::CloudFront::CachePolicy', { CachePolicyConfig: Match.objectLike({ Name: 'smash-dev-share', DefaultTTL: 60, MaxTTL: 300 }) });
    web.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: [Match.objectLike({ PathPattern: '/e/*', ViewerProtocolPolicy: 'redirect-to-https' })],
      }),
    });
    // Reads index.html from the web bucket and events from the table by its conventional name.
    web.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: { Statement: Match.arrayWith([Match.objectLike({ Action: Match.arrayWith(['dynamodb:GetItem']) })]) },
    });
    expect(JSON.stringify(web.toJSON())).toContain('smash-dev');
  });
});
