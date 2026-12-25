import { note } from '../web/shared.js';

// An error answered to the page: `key` is the message key in web/lang, `code` is the HTTP status.
export class Bad extends Error {
  constructor(key, code = 400, params) {
    super(note(key, params).error);
    Object.assign(this, { key, code, params });
  }
}
export const invalid = info => new Bad(info.code, 400, info.params);
export const reply = e => (e.key ? note(e.key, e.params) : { error: e.message });
