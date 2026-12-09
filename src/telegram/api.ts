// Minimal official Telegram Bot API client (https://core.telegram.org/bots/api) using fetch.
// No third-party bot framework: fewer dependencies, works on Workers and Node alike.
import { log } from '../lib/log';

export type Keyboard = { text: string; callback_data: string }[][];
export interface SendResult { ok: boolean; messageId?: number; error?: string; retryAfterMs?: number; permanent?: boolean }

export interface TelegramApi {
  sendMessage(chatId: string, text: string, kb?: Keyboard): Promise<SendResult>;
  editMessage(chatId: string, messageId: number, text: string, kb?: Keyboard): Promise<SendResult>;
  answerCallback(callbackId: string, text?: string): Promise<SendResult>;
}

export class HttpTelegramApi implements TelegramApi {
  constructor(private token: string, private fetchFn: typeof fetch = fetch) {}
  private async call(method: string, body: unknown, tries = 2): Promise<SendResult & { result?: { message_id?: number } }> {
    for (let i = 0; i < tries; i++) {
      try {
        const r = await this.fetchFn(`https://api.telegram.org/bot${this.token}/${method}`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
        });
        const j = await r.json() as { ok: boolean; result?: { message_id?: number }; description?: string; parameters?: { retry_after?: number } };
        if (j.ok) return { ok: true, result: j.result, messageId: j.result?.message_id };
        if (r.status === 429) return { ok: false, error: 'rate_limited', retryAfterMs: (j.parameters?.retry_after ?? 5) * 1000 };
        if (r.status >= 500 && i + 1 < tries) continue;
        // 400/403: bad request or bot blocked by user — retrying won't help
        return { ok: false, error: `${r.status} ${j.description ?? ''}`.trim(), permanent: r.status >= 400 && r.status < 500 };
      } catch (e) {
        if (i + 1 >= tries) { log('warn', 'telegram.network_error', { method, error: String(e).replace(/bot[^/]+/, 'bot***') }); return { ok: false, error: 'network' }; }
      }
    }
    return { ok: false, error: 'unknown' };
  }
  sendMessage(chatId: string, text: string, kb?: Keyboard) {
    return this.call('sendMessage', { chat_id: chatId, text, reply_markup: kb ? { inline_keyboard: kb } : undefined, link_preview_options: { is_disabled: true } });
  }
  async editMessage(chatId: string, messageId: number, text: string, kb?: Keyboard) {
    const r = await this.call('editMessageText', { chat_id: chatId, message_id: messageId, text, reply_markup: kb ? { inline_keyboard: kb } : undefined, link_preview_options: { is_disabled: true } });
    if (!r.ok && /message is not modified/.test(r.error ?? '')) return { ok: true };
    return r;
  }
  answerCallback(id: string, text?: string) { return this.call('answerCallbackQuery', { callback_query_id: id, text }); }
}

/** Test/local adapter: records calls, can simulate outages. */
export class FakeTelegramApi implements TelegramApi {
  sent: { chatId: string; text: string; kb?: Keyboard; messageId: number }[] = [];
  edits: { chatId: string; messageId: number; text: string; kb?: Keyboard }[] = [];
  answers: { id: string; text?: string }[] = [];
  down = false; private seq = 100;
  async sendMessage(chatId: string, text: string, kb?: Keyboard) {
    if (this.down) return { ok: false, error: 'network' };
    const messageId = ++this.seq; this.sent.push({ chatId, text, kb, messageId }); return { ok: true, messageId };
  }
  async editMessage(chatId: string, messageId: number, text: string, kb?: Keyboard) {
    if (this.down) return { ok: false, error: 'network' };
    this.edits.push({ chatId, messageId, text, kb }); return { ok: true };
  }
  async answerCallback(id: string, text?: string) { this.answers.push({ id, text }); return { ok: true }; }
  last() { return this.edits.at(-1) ?? this.sent.at(-1); }
}
