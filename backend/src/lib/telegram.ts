import { config } from '../config.js';

const API_BASE = 'https://api.telegram.org';

export interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

export async function botApi<T = unknown>(method: string, body?: Record<string, unknown>): Promise<T> {
  if (!config.botToken) throw new Error('BOT_TOKEN не настроен');
  const response = await fetch(`${API_BASE}/bot${config.botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(12_000),
  });

  const payload = (await response.json().catch(() => ({}))) as TelegramApiResponse<T>;
  if (!response.ok || !payload.ok) {
    throw new Error(`Telegram ${method} failed: ${payload.description ?? response.status}`);
  }
  return payload.result as T;
}

export interface InvoiceLinkParams {
  title: string;
  description: string;
  payload: string;
  amountStars: number;
  label: string;
}

/**
 * Ссылка на оплату цифрового товара в Telegram Stars.
 * Для XTR provider_token не передаётся, цена — целое число звёзд.
 * https://core.telegram.org/bots/api#createinvoicelink
 */
export async function createStarsInvoiceLink(params: InvoiceLinkParams): Promise<string> {
  const result = await botApi<string>('createInvoiceLink', {
    title: params.title,
    description: params.description,
    payload: params.payload,
    currency: 'XTR',
    prices: [{ label: params.label, amount: Math.trunc(params.amountStars) }],
  });
  return result;
}

export async function answerPreCheckoutQuery(id: string, ok: boolean, errorMessage?: string): Promise<void> {
  await botApi('answerPreCheckoutQuery', {
    pre_checkout_query_id: id,
    ok,
    ...(errorMessage ? { error_message: errorMessage } : {}),
  });
}

export async function refundStarPayment(userId: number, chargeId: string): Promise<void> {
  await botApi('refundStarPayment', { user_id: userId, telegram_payment_charge_id: chargeId });
}

export async function sendMessage(chatId: number, text: string): Promise<void> {
  await botApi('sendMessage', { chat_id: chatId, text, disable_web_page_preview: true });
}

/** Reply with an inline button that opens the Mini App directly from the chat. */
export async function sendWebAppButton(params: { chatId: number; text: string; url: string; label: string }): Promise<void> {
  await botApi('sendMessage', {
    chat_id: params.chatId,
    text: params.text,
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: params.label, web_app: { url: params.url } }]] },
  });
}
