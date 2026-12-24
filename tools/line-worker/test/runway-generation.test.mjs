import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  handleRunwayGenerationRoutes,
  runRunwayGenerationCycle,
  runwayGenerationReadiness
} from '../src/runway-generation.mjs';
import { handleRunwayMediaRoute } from '../src/social-media-r2.mjs';
import { handleSocialAdminRoutes } from '../src/social-publisher.mjs';

const queueMigration = readFileSync(new URL('../migrations/0006_social_post_queue.sql', import.meta.url), 'utf8');
const runwayMigration = readFileSync(new URL('../migrations/0050_runway_video_generation.sql', import.meta.url), 'utf8');
const initialTestJob = readFileSync(new URL('../ops/runway/initial_test_job_20260813.sql', import.meta.url), 'utf8');

function d1Database(database) {
  class Query {
    constructor(sql, values = []) {
      this.sql = sql;
      this.values = values;
    }
    bind(...values) { return new Query(this.sql, values); }
    async first() { return database.prepare(this.sql).get(...this.values); }
    async all() { return { results: database.prepare(this.sql).all(...this.values) }; }
    async run() {
      const result = database.prepare(this.sql).run(...this.values);
      return { meta: { changes: Number(result.changes) } };
    }
  }
  return {
    prepare: (sql) => new Query(sql),
    async batch(statements) {
      database.exec('BEGIN IMMEDIATE');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

function insertApprovedJob(database, overrides = {}) {
  const row = {
    job_id: 'runway-test-20260813-v1',
    post_id: 'hoshilu-runway-test-20260813-v1',
    request_fingerprint: 'fingerprint-v1',
    status: 'APPROVED',
    recipe: 'product_ugc',
    recipe_version: '2026-06',
    character_image_url: 'https://hoshilu.app/social/runway/hoshilu-approved-model-reference-v1.jpg',
    product_image_url: 'https://hoshilu.app/social/runway/hoshilu-product-screen-v1.jpg',
    duration_seconds: 8,
    ratio: '720:1280',
    audio: 1,
    product_info: 'HOSHILUは、名前が分からない商品も覚えている特徴から探せる商品検索サービスです。',
    user_concept: '日本語で短く、事実だけを話す。',
    caption: '名前が分からなくても、欲しい物を探せる。※この動画はAI生成・AI加工映像です。',
    link: 'https://hoshilu.app/?utm_source=instagram&utm_medium=organic_social&utm_campaign=hoshilu_runway_test&utm_content=20260813',
    expected_credits: 336,
    rights_confirmed: 1,
    ai_disclosure_confirmed: 1,
    scheduled_at: '2026-08-13T00:00:00.000Z',
    created_at: '2026-08-13T00:00:00.000Z',
    updated_at: '2026-08-13T00:00:00.000Z',
    ...overrides
  };
  const columns = Object.keys(row);
  database.prepare(`INSERT INTO runway_generation_jobs (${columns.join(',')})
    VALUES (${columns.map(() => '?').join(',')})`).run(...columns.map((column) => row[column]));
}

function testEnvironment(database, stored, overrides = {}) {
  return {
    RUNWAY_GENERATION_ENABLED: 'true',
    RUNWAYML_API_SECRET: 'test-secret-never-log',
    RUNWAY_INITIAL_TEST_CREDIT_LIMIT: '1000',
    RUNWAY_MONTHLY_CREDIT_LIMIT: '3000',
    SOCIAL_ADMIN_SECRET: 's'.repeat(32),
    PRODUCT_DB: d1Database(database),
    SOCIAL_MEDIA_BUCKET: {
      async put(key, body, options) {
        const bytes = new Uint8Array(await new Response(body).arrayBuffer());
        stored.push({ key, bytes, options, httpEtag: '"stored-etag"', etag: 'stored-etag' });
        return { size: bytes.byteLength, httpEtag: '"stored-etag"' };
      },
      async head(key) {
        const object = [...stored].reverse().find((entry) => entry.key === key);
        if (!object) return null;
        return {
          key,
          size: object.bytes.byteLength,
          httpEtag: object.httpEtag,
          etag: object.etag,
          httpMetadata: object.options?.httpMetadata || {}
        };
      },
      async delete(key) { stored.push({ deleted: key }); }
    },
    ...overrides
  };
}

test('Runway readiness never exposes the API secret', () => {
  const readiness = runwayGenerationReadiness({
    RUNWAY_GENERATION_ENABLED: 'true',
    RUNWAYML_API_SECRET: 'must-not-appear',
    PRODUCT_DB: {},
    SOCIAL_MEDIA_BUCKET: {}
  });
  assert.deepEqual(readiness, {
    api_configured: true,
    database_configured: true,
    media_storage_configured: true,
    enabled: true,
    ready: true
  });
  assert.doesNotMatch(JSON.stringify(readiness), /must-not-appear/);
});

test('初回テストジョブは許諾・AI表記・UTM・336 creditsを固定して冪等登録する', () => {
  const database = new DatabaseSync(':memory:');
  database.exec(runwayMigration);
  database.exec(initialTestJob);
  database.exec(initialTestJob);
  const job = database.prepare('SELECT * FROM runway_generation_jobs').get();
  assert.equal(job.status, 'APPROVED');
  assert.equal(job.expected_credits, 336);
  assert.equal(job.max_attempts, 1);
  assert.equal(job.rights_confirmed, 1);
  assert.equal(job.ai_disclosure_confirmed, 1);
  assert.match(job.caption, /AI生成・AI加工映像/);
  assert.equal(new URL(job.link).searchParams.get('utm_content'), 'runway_product_ugc_test_20260813_v1');
  const fingerprintPayload = {
    recipe: job.recipe,
    recipe_version: job.recipe_version,
    character_image_url: job.character_image_url,
    product_image_url: job.product_image_url,
    duration_seconds: job.duration_seconds,
    ratio: job.ratio,
    audio: job.audio,
    expected_credits: job.expected_credits,
    product_info: job.product_info,
    user_concept: job.user_concept
  };
  assert.equal(job.request_fingerprint,
    createHash('sha256').update(JSON.stringify(fingerprintPayload)).digest('hex'));
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM runway_generation_jobs').get().total, 1);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM runway_approval_grants').get().total, 1);
});

test('承認済み1件だけを生成し、R2保存後はREVIEW_REQUIREDで停止する', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec('PRAGMA foreign_keys=ON');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  insertApprovedJob(database);
  const stored = [];
  const env = testEnvironment(database, stored);
  let creates = 0;
  let taskChecks = 0;
  const providerFetch = async (url, options = {}) => {
    if (url.endsWith('/v1/organization')) {
      return Response.json({ creditBalance: 1000, tier: {}, usage: {} });
    }
    if (url.endsWith('/v1/organization/usage')) {
      return Response.json({ models: [], results: [] });
    }
    if (url.endsWith('/v1/recipes/product_ugc')) {
      creates += 1;
      assert.equal(options.headers.authorization, 'Bearer test-secret-never-log');
      assert.equal(JSON.parse(options.body).duration, 8);
      return Response.json({ id: 'provider-task-1' });
    }
    if (url.endsWith('/v1/tasks/provider-task-1')) {
      taskChecks += 1;
      return Response.json({
        id: 'provider-task-1', status: 'SUCCEEDED',
        output: ['https://cdn.runway.example/output.mp4']
      });
    }
    if (url === 'https://cdn.runway.example/output.mp4') {
      return new Response(new Uint8Array([0, 1, 2, 3]), {
        headers: { 'content-type': 'video/mp4', 'content-length': '4' }
      });
    }
    return Response.json({ error: 'unexpected' }, { status: 404 });
  };

  const submitted = await runRunwayGenerationCycle(env, new Date('2026-08-13T08:00:00.000Z'), providerFetch);
  assert.equal(submitted.result.action, 'submitted');
  assert.equal(submitted.result.expected_credits, 336);
  assert.equal(creates, 1);
  assert.equal(database.prepare("SELECT status FROM runway_generation_jobs").get().status, 'PROCESSING');
  assert.equal(database.prepare("SELECT COUNT(*) AS total FROM runway_cost_reservations WHERE status='SUBMITTED'").get().total, 2);

  const generated = await runRunwayGenerationCycle(env, new Date('2026-08-13T08:15:00.000Z'), providerFetch);
  assert.equal(generated.result.action, 'generated_review_required');
  assert.equal(taskChecks, 1);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].key, 'runway/runway-test-20260813-v1/output.mp4');
  assert.equal(database.prepare("SELECT status FROM runway_generation_jobs").get().status, 'GENERATED_REVIEW_REQUIRED');
  assert.equal(database.prepare("SELECT status FROM social_post_queue").get().status, 'REVIEW_REQUIRED');
  assert.equal(database.prepare("SELECT COUNT(*) AS total FROM runway_cost_reservations WHERE status='SETTLED'").get().total, 2);

  const rawMedia = await handleRunwayMediaRoute(new Request(
    'https://hoshilu.app/api/social/media/runway/runway-test-20260813-v1.mp4'
  ), env);
  assert.equal(rawMedia.status, 404);

  const genericApproval = await handleSocialAdminRoutes(new Request(
    'https://hoshilu.app/api/internal/social/approve', {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(32)}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        post_id: 'hoshilu-runway-test-20260813-v1',
        scheduled_at: '2026-08-13T09:00:00.000Z'
      })
    }
  ), env);
  assert.equal(genericApproval.status, 409);
  assert.equal((await genericApproval.json()).error, 'RUNWAY_QA_REQUIRED');
  assert.equal(database.prepare("SELECT status FROM social_post_queue").get().status, 'REVIEW_REQUIRED');

  const prematureApproval = await handleRunwayGenerationRoutes(new Request(
    'https://hoshilu.app/api/internal/runway/approve', {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(32)}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        job_id: 'runway-test-20260813-v1',
        scheduled_at: '2026-08-13T09:00:00.000Z',
        checks: { identity_consistent: true }
      })
    }
  ), env);
  assert.equal(prematureApproval.status, 409);
  assert.equal((await prematureApproval.json()).error, 'RUNWAY_QA_INCOMPLETE');

  const stopped = await runRunwayGenerationCycle(env, new Date('2026-08-13T08:30:00.000Z'), providerFetch);
  assert.equal(stopped.result.action, 'review_required');
  assert.equal(creates, 1);

  const completeChecks = Object.fromEntries([
    'identity_consistent', 'face_hands_ok', 'hoshilu_visible', 'japanese_subtitles',
    'url_visible', 'audio_present', 'no_unrelated_brand', 'factual', 'ai_disclosure',
    'rights_confirmed', 'duplicate_checked', 'postprocessed'
  ].map((name) => [name, true]));

  const rawApproval = await handleRunwayGenerationRoutes(new Request(
    'https://hoshilu.app/api/internal/runway/approve', {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(32)}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        job_id: 'runway-test-20260813-v1',
        scheduled_at: '2026-08-13T09:00:00.000Z',
        checks: completeChecks
      })
    }
  ), env);
  assert.equal(rawApproval.status, 409);
  assert.deepEqual(await rawApproval.json(), {
    ok: false,
    error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
    reason: 'STORAGE_KEY_INVALID'
  });
  assert.equal(database.prepare('SELECT status FROM runway_generation_jobs').get().status,
    'GENERATED_REVIEW_REQUIRED');
  assert.equal(database.prepare('SELECT status FROM social_post_queue').get().status, 'REVIEW_REQUIRED');

  const processedKey = `runway/runway-test-20260813-v1/postprocessed-${'a'.repeat(64)}.mp4`;
  const processedBytes = new Uint8Array([9, 8, 7, 6, 5]);
  const processedObject = await env.SOCIAL_MEDIA_BUCKET.put(processedKey, processedBytes, {
    httpMetadata: { contentType: 'video/mp4' }
  });
  database.prepare(`UPDATE runway_generation_jobs SET storage_key=?,storage_etag=?,
    storage_size_bytes=?,storage_content_type='video/mp4' WHERE job_id=?`).run(
    processedKey, processedObject.httpEtag, processedBytes.byteLength, 'runway-test-20260813-v1'
  );

  const approval = await handleRunwayGenerationRoutes(new Request(
    'https://hoshilu.app/api/internal/runway/approve', {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(32)}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        job_id: 'runway-test-20260813-v1',
        scheduled_at: '2026-08-13T09:00:00.000Z',
        checks: completeChecks
      })
    }
  ), env);
  assert.equal(approval.status, 200);
  assert.equal(database.prepare('SELECT status FROM runway_generation_jobs').get().status, 'APPROVED_FOR_POST');
  assert.equal(database.prepare('SELECT status FROM social_post_queue').get().status, 'APPROVED');
  assert.equal(database.prepare('SELECT initial_test_completed FROM runway_budget_policy').get().initial_test_completed, 1);
  assert.equal(database.prepare('SELECT media_url FROM social_post_queue').get().media_url,
    'https://hoshilu.app/api/social/media/runway/runway-test-20260813-v1.mp4');
  // 2026-10-10 X 停止中（X_PUBLISHING_ENABLED が true 以外）は承認しても X 行を作らず、手動の X 相互投稿も断る。
  assert.equal(env.X_PUBLISHING_ENABLED === 'true', false);
  assert.equal(database.prepare("SELECT COUNT(*) AS total FROM social_post_queue WHERE platform='X'").get().total, 0);
  const crosspost = await handleRunwayGenerationRoutes(new Request(
    'https://hoshilu.app/api/internal/runway/crosspost-x', {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(32)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ job_id: 'runway-test-20260813-v1' })
    }
  ), env);
  assert.equal(crosspost.status, 409);
  assert.equal((await crosspost.json()).error, 'X_PUBLISHING_PAUSED');
  assert.equal(database.prepare("SELECT COUNT(*) AS total FROM social_post_queue WHERE platform='X'").get().total, 0);
});

test('Runway報告使用量が初回上限を超える生成はAPI送信前に止める', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  insertApprovedJob(database, { job_id: 'budget-job', post_id: 'budget-post', request_fingerprint: 'budget-fp' });
  const env = testEnvironment(database, []);
  let creates = 0;
  const providerFetch = async (url) => {
    if (url.endsWith('/v1/organization')) return Response.json({ creditBalance: 1000, tier: {}, usage: {} });
    if (url.endsWith('/v1/organization/usage')) {
      return Response.json({
        models: ['product_ugc'],
        results: [{ date: '2026-08-13', usedCredits: [{ model: 'product_ugc', amount: 800 }] }]
      });
    }
    creates += 1;
    return Response.json({ id: 'must-not-create' });
  };
  const result = await runRunwayGenerationCycle(env, new Date('2026-08-13T09:00:00.000Z'), providerFetch);
  assert.equal(result.result.action, 'blocked');
  assert.equal(result.result.error, 'RUNWAY_INITIAL_TEST_LIMIT');
  assert.equal(creates, 0);
  assert.equal(database.prepare("SELECT status FROM runway_generation_jobs").get().status, 'BUDGET_BLOCKED');
});

test('投稿キューとの承認競合時は初回1000-credit上限を解除しない', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  const processedKey = `runway/runway-test-20260813-v1/postprocessed-${'b'.repeat(64)}.mp4`;
  insertApprovedJob(database, {
    status: 'GENERATED_REVIEW_REQUIRED',
    storage_key: processedKey,
    storage_etag: '"stored-etag"',
    storage_size_bytes: 4,
    storage_content_type: 'video/mp4',
    qa_status: 'PENDING'
  });
  const stored = [];
  const env = testEnvironment(database, stored);
  await env.SOCIAL_MEDIA_BUCKET.put(processedKey, new Uint8Array([1, 2, 3, 4]), {
    httpMetadata: { contentType: 'video/mp4' }
  });
  const checks = Object.fromEntries([
    'identity_consistent', 'face_hands_ok', 'hoshilu_visible', 'japanese_subtitles',
    'url_visible', 'audio_present', 'no_unrelated_brand', 'factual', 'ai_disclosure',
    'rights_confirmed', 'duplicate_checked', 'postprocessed'
  ].map((name) => [name, true]));
  const response = await handleRunwayGenerationRoutes(new Request(
    'https://hoshilu.app/api/internal/runway/approve', {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(32)}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        job_id: 'runway-test-20260813-v1',
        scheduled_at: '2026-08-13T09:00:00.000Z',
        checks
      })
    }
  ), env);
  assert.equal(response.status, 409);
  assert.equal(database.prepare('SELECT initial_test_completed FROM runway_budget_policy').get().initial_test_completed, 0);
});

test('Runway承認はpostprocessed R2実体とDBメタデータをfail-closedで照合する', async (t) => {
  const completeChecks = Object.fromEntries([
    'identity_consistent', 'face_hands_ok', 'hoshilu_visible', 'japanese_subtitles',
    'url_visible', 'audio_present', 'no_unrelated_brand', 'factual', 'ai_disclosure',
    'rights_confirmed', 'duplicate_checked', 'postprocessed'
  ].map((name) => [name, true]));
  const jobId = 'runway-test-20260813-v1';
  const processedKey = `runway/${jobId}/postprocessed-${'c'.repeat(64)}.mp4`;
  const validHead = {
    key: processedKey,
    size: 4,
    httpEtag: '"verified-etag"',
    etag: 'verified-etag',
    httpMetadata: { contentType: 'video/mp4' }
  };
  const cases = [
    {
      name: 'postprocessed key belongs to a different job',
      job: { storage_key: `runway/another-job/postprocessed-${'c'.repeat(64)}.mp4` },
      head: validHead,
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'STORAGE_KEY_INVALID'
    },
    {
      name: 'postprocessed key digest is not 64 hex characters',
      job: { storage_key: `runway/${jobId}/postprocessed-${'z'.repeat(64)}.mp4` },
      head: validHead,
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'STORAGE_KEY_INVALID'
    },
    {
      name: 'R2 object missing',
      head: null,
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'OBJECT_NOT_FOUND'
    },
    {
      name: 'R2 content type mismatch',
      head: { ...validHead, httpMetadata: { contentType: 'application/octet-stream' } },
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'CONTENT_TYPE_MISMATCH'
    },
    {
      name: 'database content type mismatch',
      job: { storage_content_type: 'application/octet-stream' },
      head: validHead,
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'CONTENT_TYPE_MISMATCH'
    },
    {
      name: 'R2 size mismatch',
      head: { ...validHead, size: 5 },
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'SIZE_MISMATCH'
    },
    {
      name: 'recorded ETag mismatch',
      head: { ...validHead, httpEtag: '"other-etag"', etag: 'other-etag' },
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'ETAG_MISMATCH'
    },
    {
      name: 'blank database ETag is not treated as NULL',
      job: { storage_etag: '' },
      head: validHead,
      status: 409,
      error: 'RUNWAY_POSTPROCESSED_MEDIA_INVALID',
      reason: 'ETAG_MISMATCH'
    },
    {
      name: 'R2 head unavailable',
      throws: true,
      status: 503,
      error: 'RUNWAY_MEDIA_STORAGE_UNAVAILABLE',
      reason: 'STORAGE_UNAVAILABLE'
    },
    {
      name: 'NULL database ETag is allowed when key type and size match',
      job: { storage_etag: null },
      head: validHead,
      status: 200
    }
  ];

  for (const mediaCase of cases) {
    await t.test(mediaCase.name, async () => {
      const database = new DatabaseSync(':memory:');
      database.exec(queueMigration);
      database.exec(runwayMigration);
      insertApprovedJob(database, {
        status: 'GENERATED_REVIEW_REQUIRED',
        storage_key: processedKey,
        storage_etag: '"verified-etag"',
        storage_size_bytes: 4,
        storage_content_type: 'video/mp4',
        qa_status: 'PENDING',
        ...(mediaCase.job || {})
      });
      database.prepare(`INSERT INTO social_post_queue
        (post_id,platform,caption,link,media_url,scheduled_at,status,created_at,updated_at)
        VALUES (?,'INSTAGRAM','','','','2026-08-13T09:00:00.000Z','REVIEW_REQUIRED',?,?)`).run(
        'hoshilu-runway-test-20260813-v1',
        '2026-08-13T08:00:00.000Z',
        '2026-08-13T08:00:00.000Z'
      );
      const env = testEnvironment(database, [], {
        SOCIAL_MEDIA_BUCKET: {
          async head() {
            if (mediaCase.throws) throw new Error('temporary R2 failure');
            return mediaCase.head;
          }
        }
      });
      const response = await handleRunwayGenerationRoutes(new Request(
        'https://hoshilu.app/api/internal/runway/approve', {
          method: 'POST',
          headers: { authorization: `Bearer ${'s'.repeat(32)}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            job_id: jobId,
            scheduled_at: '2026-08-13T09:00:00.000Z',
            checks: completeChecks
          })
        }
      ), env);
      assert.equal(response.status, mediaCase.status);
      const body = await response.json();
      if (mediaCase.status === 200) {
        assert.equal(body.status, 'APPROVED_FOR_POST');
        assert.equal(database.prepare('SELECT status FROM runway_generation_jobs').get().status,
          'APPROVED_FOR_POST');
        assert.equal(database.prepare('SELECT status FROM social_post_queue').get().status, 'APPROVED');
      } else {
        assert.equal(body.error, mediaCase.error);
        assert.equal(body.reason, mediaCase.reason);
        assert.equal(database.prepare('SELECT status FROM runway_generation_jobs').get().status,
          'GENERATED_REVIEW_REQUIRED');
        assert.equal(database.prepare('SELECT status FROM social_post_queue').get().status, 'REVIEW_REQUIRED');
        assert.equal(database.prepare('SELECT initial_test_completed FROM runway_budget_policy').get().initial_test_completed, 0);
      }
      database.close();
    });
  }
});

test('課金見込みと確定料金式が一致しないジョブは送信しない', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  insertApprovedJob(database, {
    job_id: 'mismatch-job', post_id: 'mismatch-post', request_fingerprint: 'mismatch-fp', expected_credits: 40
  });
  const env = testEnvironment(database, []);
  let creates = 0;
  const providerFetch = async (url) => {
    if (url.endsWith('/v1/organization')) return Response.json({ creditBalance: 1000, tier: {}, usage: {} });
    if (url.endsWith('/v1/organization/usage')) return Response.json({ models: [], results: [] });
    creates += 1;
    return Response.json({ id: 'must-not-create' });
  };
  const result = await runRunwayGenerationCycle(env, new Date('2026-08-13T09:00:00.000Z'), providerFetch);
  assert.equal(result.result.error, 'RUNWAY_COST_MISMATCH');
  assert.equal(creates, 0);
  assert.equal(database.prepare("SELECT status FROM runway_generation_jobs").get().status, 'FAILED_FINAL');
});

test('生成APIの2xx応答にtask IDがない場合は予算を保持して再送しない', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  insertApprovedJob(database, { job_id: 'unknown-job', post_id: 'unknown-post', request_fingerprint: 'unknown-fp' });
  const env = testEnvironment(database, []);
  let creates = 0;
  const providerFetch = async (url) => {
    if (url.endsWith('/v1/organization')) return Response.json({ creditBalance: 1000 });
    if (url.endsWith('/v1/organization/usage')) return Response.json({ results: [] });
    if (url.endsWith('/v1/recipes/product_ugc')) {
      creates += 1;
      return Response.json({});
    }
    return Response.json({}, { status: 404 });
  };
  const first = await runRunwayGenerationCycle(env, new Date('2026-08-13T09:00:00.000Z'), providerFetch);
  assert.equal(first.result.action, 'unknown');
  assert.equal(database.prepare('SELECT status FROM runway_generation_jobs').get().status, 'AMBIGUOUS_SUBMISSION');
  assert.equal(database.prepare("SELECT COUNT(*) AS total FROM runway_cost_reservations WHERE status='UNKNOWN'").get().total, 2);
  const second = await runRunwayGenerationCycle(env, new Date('2026-08-13T09:15:00.000Z'), providerFetch);
  assert.equal(second.result.action, 'manual_reconciliation_required');
  assert.equal(creates, 1);
});

test('Runway使用量応答の形が不明な場合は生成をfail-closedする', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  insertApprovedJob(database, { job_id: 'usage-job', post_id: 'usage-post', request_fingerprint: 'usage-fp' });
  const env = testEnvironment(database, []);
  let creates = 0;
  const providerFetch = async (url) => {
    if (url.endsWith('/v1/organization')) return Response.json({ creditBalance: 1000 });
    if (url.endsWith('/v1/organization/usage')) return Response.json({ unexpected: [] });
    creates += 1;
    return Response.json({ id: 'must-not-create' });
  };
  const result = await runRunwayGenerationCycle(env, new Date('2026-08-13T09:00:00.000Z'), providerFetch);
  assert.equal(result.action, 'usage_sync_failed');
  assert.equal(creates, 0);
  assert.equal(database.prepare('SELECT status FROM runway_generation_jobs').get().status, 'APPROVED');
});

// 2026-11-20: 使用量 API の開始日は 89 日前より古くしない（8/13 起点のままだと 11/11 から usage_sync_failed）
test('使用量の取得は開始日を 89 日前までに抑え、11 月でも usage_sync_failed にならない', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  const env = testEnvironment(database, []);
  const bodies = [];
  const providerFetch = async (url, options = {}) => {
    if (url.endsWith('/v1/organization')) return Response.json({ creditBalance: 2024, tier: {}, usage: {} });
    if (url.endsWith('/v1/organization/usage')) {
      const body = JSON.parse(options.body || '{}');
      bodies.push(body);
      const days = (Date.parse(body.beforeDate) - Date.parse(body.startDate)) / 86400000;
      if (days > 90) return Response.json({ error: 'range too large' }, { status: 400 });
      return Response.json({ models: [], results: [] });
    }
    return Response.json({}, { status: 404 });
  };
  const result = await runRunwayGenerationCycle(env, new Date('2026-11-20T09:00:00.000Z'), providerFetch);
  assert.notEqual(result.action, 'usage_sync_failed');
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].startDate, '2026-08-23');
  assert.equal(bodies[0].beforeDate, '2026-11-21');
});

// 2026-12-24 大隆さん「実際の使用量で数える」「OQ2もホシルのクレジットで作ってるよ」:
// 月の上限は、Runway の記録（組織全体・OQ2 を含む）と HOSHILU の記録の多い方＋作成中の分で数える（足さない）
test('月の上限: HOSHILU の記録と Runway の記録を二重に数えず、多い方で数える（OQ2 の分は Runway の記録に入る）', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  insertApprovedJob(database, { job_id: 'month-job', post_id: 'month-post', request_fingerprint: 'month-fp' });
  database.prepare('UPDATE runway_budget_policy SET initial_test_completed=1, monthly_cap_credits=6000 WHERE policy_id=1').run();
  const env = { ...testEnvironment(database, []), RUNWAY_MONTHLY_CREDIT_LIMIT: '6000' };
  // HOSHILU の記録 3,024（9 本・済んだ生成）。過去の回の行だけを置くので外部キーは外す
  database.exec('PRAGMA foreign_keys=OFF');
  const settle = database.prepare(`INSERT INTO runway_cost_reservations (reservation_id,attempt_id,job_id,scope,period_key,credits,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)`);
  for (let i = 0; i < 9; i += 1) settle.run(`r${i}`, `a${i}`, `old-job-${i}`, 'MONTH', '2026-12', 336, 'SETTLED', '2026-12-10T00:00:00Z', '2026-12-10T00:00:00Z');
  database.exec('PRAGMA foreign_keys=ON');
  let creates = 0;
  const providerFetch = (month) => async (url) => {
    if (url.endsWith('/v1/organization')) return Response.json({ creditBalance: 1073, tier: {}, usage: {} });
    if (url.endsWith('/v1/organization/usage')) {
      return Response.json({ models: ['product_ugc'], results: [{ date: '2026-12-20', usedCredits: [{ model: 'product_ugc', amount: month }] }] });
    }
    if (url.endsWith('/v1/recipes/product_ugc')) { creates += 1; return Response.json({ id: 'month-task' }); }
    return Response.json({ id: 'month-task', status: 'RUNNING' });
  };
  // Runway の記録 3,799（HOSHILU 3,024＋OQ2 775）: 3,799＋336 ≤ 6,000 なので作る（以前は 3,024＋3,799＋336 で止めていた）
  const ok = await runRunwayGenerationCycle(env, new Date('2026-12-24T09:30:00.000Z'), providerFetch(3799));
  assert.equal(ok.result.action, 'submitted');
  assert.equal(creates, 1);
});

test('月の上限: Runway の記録（OQ2 を含む）が上限に近ければ止める', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(queueMigration);
  database.exec(runwayMigration);
  insertApprovedJob(database, { job_id: 'cap-job', post_id: 'cap-post', request_fingerprint: 'cap-fp' });
  database.prepare('UPDATE runway_budget_policy SET initial_test_completed=1, monthly_cap_credits=6000 WHERE policy_id=1').run();
  const env = { ...testEnvironment(database, []), RUNWAY_MONTHLY_CREDIT_LIMIT: '6000' };
  let creates = 0;
  const providerFetch = async (url) => {
    if (url.endsWith('/v1/organization')) return Response.json({ creditBalance: 5000, tier: {}, usage: {} });
    if (url.endsWith('/v1/organization/usage')) return Response.json({ models: ['product_ugc'], results: [{ date: '2026-12-20', usedCredits: [{ model: 'product_ugc', amount: 5800 }] }] });
    creates += 1;
    return Response.json({ id: 'must-not-create' });
  };
  const result = await runRunwayGenerationCycle(env, new Date('2026-12-24T09:30:00.000Z'), providerFetch);
  assert.equal(result.result.action, 'blocked');
  assert.equal(result.result.error, 'RUNWAY_MONTHLY_LIMIT');
  assert.equal(creates, 0);
});
