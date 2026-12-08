/**
 * Lambda Function URL behind the CloudFront `/e/*` behaviour. Serves the SPA shell with Open Graph
 * tags for the event in the path; everything else about the page is unchanged (same assets, same
 * routing), so the app boots exactly as it would from S3.
 */
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { loadConfig } from '../config';
import { DynamoStore, createDocumentClient } from '../repo/dynamo-store';
import { EventsRepo } from '../repo/events';
import { renderShareHtml } from '../share/og';

const config = loadConfig();
const bucket = process.env.WEB_BUCKET ?? '';
/** Set when a custom domain is configured; otherwise taken per request from the viewer host. */
const fixedWebUrl = process.env.APP_WEB_URL;
const events = new EventsRepo(new DynamoStore(createDocumentClient({ region: config.region }), config.tableName));
const s3 = new S3Client({ region: config.region });

/**
 * Always read the current shell. A web publish replaces the hashed asset files, so a cached copy of
 * index.html from before the publish points at scripts that no longer exist (blank page). The
 * CloudFront cache in front of this function (60 s) absorbs the load; S3 reads of a few KB are cheap.
 */
async function loadTemplate(): Promise<string> {
  const out = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: 'index.html' }));
  return (await out.Body?.transformToString('utf-8')) ?? '';
}

const EVENT_PATH = /^\/e\/([A-Za-z0-9_-]{6,64})\/?$/;

export const handler = async (req: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const html = await loadTemplate();
  const id = EVENT_PATH.exec(req.rawPath ?? '')?.[1];
  // CloudFront's viewer-request function copies the public host into x-forwarded-host.
  const host = req.headers?.['x-forwarded-host'] ?? req.headers?.host;
  const appWebUrl = fixedWebUrl ?? (host ? `https://${host}` : config.appWebUrl);
  const imageUrl = `${appWebUrl.replace(/\/+$/, '')}/og-image.jpg`;
  let body = html;
  if (id) {
    try {
      const event = await events.get(id);
      body = renderShareHtml(html, event && event.status !== 'draft' ? event : undefined, { appWebUrl, imageUrl });
    } catch (err) {
      console.error('share page: event lookup failed', { id, err });
    }
  }
  return {
    statusCode: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=60',
    },
    body,
  };
};
