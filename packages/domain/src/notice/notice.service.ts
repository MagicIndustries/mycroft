import type { NoticeKind } from '@app/shared/notice/notice.constants.js';
import { noticeRepository as repo } from './notice.repository.js';
import { noticeServiceBase as base } from './notice.service.base.js';

// Owned forever — hodor never touches this file. Domain-specific work lives
// here; override base methods by redefining them (base.method() delegates).
//
// A notice is something Mycroft tells the operator unasked that belongs to no
// thread (their rule, 2026-12-22: "if they don't have a thread already maybe
// make them a notification"). It sits in the needs-you list until it is
// dismissed, or a thread is started from it.

export const noticeService = {
  ...base,
  // -- custom domain methods below --
  findOpen: () => repo.findOpen(),
  findLatest: (kind: NoticeKind) => repo.findLatest(kind),
  findOpenOf: (kind: NoticeKind) => repo.findOpenOf(kind),
};
