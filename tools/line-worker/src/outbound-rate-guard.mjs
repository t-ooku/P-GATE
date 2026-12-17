// 2026-12-17 大隆さん「A: 楽天のアカウントを守るのを優先して」:
// 12/16 19:40〜21:02 JST に、セッションの無い 1 つの相手から /go（購入先へのリンク）が 390 回押され、
// 楽天アフィリエイトのクリックが 1 日 281 件に跳ねた（人のクリックはふだん 1 日 0〜30 件）。
// 名乗っていない自動操作は isCrawlerUserAgent では止まらず、アフィリエイトのリンクへそのまま飛んでいた。
//
// 決まり: 同じ接続元（IP）から 10 分間に 20 回を超えて /go が押されたら、21 回目からは購入先へ飛ばさず
// 「少し待ってください」（429）を返す。計測・送客料の消化もしない。人が 10 分で 20 回以上
// 購入先のボタンを押すことはほぼ無いので、ふつうの利用者には効かない。
// IP はそのまま保存しない（秘密の値と合わせたハッシュを、Cloudflare のキャッシュに 10 分だけ数として置く）。
// キャッシュはデータセンターごとで、同時の押下は数え漏れることがある（大量の連続を止めるための目安）。
// 記録済みのデータ（outbound_commerce_events など）は消さない・書き換えない。

export const GO_RATE_RULES = Object.freeze({ windowMs: 10 * 60 * 1000, maxPerWindow: 20 });
const KEY_PREFIX = 'https://go-rate.hoshilu.internal/v1/';

async function clientKey(ip, secret) {
  const bytes = new TextEncoder().encode(`${String(secret || '')}|go-rate|${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

// 押下を 1 回数え、上限を超えたら true。接続元が分からない・キャッシュが使えない時は止めない（false）。
export async function goRateExceeded(request, { cache = globalThis.caches?.default ?? null, now = Date.now(), secret = '', rules = GO_RATE_RULES, disabled = false } = {}) {
  if (disabled || !cache) return false;
  const ip = String(request.headers.get('cf-connecting-ip') || '').trim();
  if (!ip) return false;
  try {
    const bucket = Math.floor(now / rules.windowMs);
    const key = new Request(`${KEY_PREFIX}${await clientKey(ip, secret)}/${bucket}`);
    const hit = await cache.match(key);
    const count = (hit ? Number(await hit.text()) || 0 : 0) + 1;
    const ttl = Math.max(1, Math.ceil(((bucket + 1) * rules.windowMs - now) / 1000));
    await cache.put(key, new Response(String(count), { headers: { 'cache-control': `max-age=${ttl}`, 'content-type': 'text/plain' } }));
    return count > rules.maxPerWindow;
  } catch {
    return false;
  }
}

export function goRateLimitedResponse(rules = GO_RATE_RULES) {
  const minutes = Math.round(rules.windowMs / 60000);
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>少し待ってください | HOSHILU</title></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.7"><h1 style="font-size:1.2rem">少し待ってください</h1>
<p>短い時間に購入先へのリンクが何度も開かれたため、いったん止めています。${minutes}分ほど待ってから、もう一度お試しください。</p>
<p><a href="/">HOSHILUのトップへ戻る</a></p></body></html>`;
  return new Response(html, { status: 429, headers: { 'content-type': 'text/html; charset=utf-8', 'retry-after': String(Math.round(rules.windowMs / 1000)), 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
