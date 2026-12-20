// SPDX-License-Identifier: MIT OR Apache-2.0

import { describe, expect, it } from 'vitest';
import {
  applyVttOffset,
  decodeSubtitleBytes,
  isArabicLang,
  isLikelyPersianOrUrduText,
  isPersianOrUrduLang,
  sortAndMarkSubtitles,
  srtToVtt,
  type RemoteSubtitle,
} from './subtitles';

describe('tabeeni subtitles', () => {
  it('converts SRT timestamps to WEBVTT', () => {
    const srt = '1\r\n00:01:02,500 --> 00:01:05,750\r\nمرحباً بكم\r\n\r\n2\r\n00:02:00,000 --> 00:02:03,000\r\nHello';
    const vtt = srtToVtt(srt);
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:01:02.500 --> 00:01:05.750');
    expect(vtt).toContain('مرحباً بكم');
  });

  it('decodes Windows-1256 Arabic bytes to UTF-8 string', () => {
    // Windows-1256 bytes for "مرحبا" (م=0xE3, ر=0xD1, ح=0xCD, ب=0xC8, ا=0xC7)
    const win1256Bytes = new Uint8Array([0xe3, 0xd1, 0xcd, 0xc8, 0xc7]);
    const decoded = decodeSubtitleBytes(win1256Bytes);
    expect(decoded).toBe('مرحبا');
  });

  it('shifts WEBVTT cue timestamps by offsetSecs and applies line position', () => {
    const vtt = 'WEBVTT\n\n00:00:10.000 --> 00:00:12.500\nLine 1\n';
    const plus = applyVttOffset(vtt, 0.5, 'default');
    expect(plus).toContain('00:00:10.500 --> 00:00:13.000 line:86%');
    const minus = applyVttOffset(vtt, -1.5, 'high');
    expect(minus).toContain('00:00:08.500 --> 00:00:11.000 line:78%');
  });

  it('accepts Arabic language codes and rejects Persian/Urdu codes', () => {
    expect(isArabicLang('ar')).toBe(true);
    expect(isArabicLang('ara')).toBe(true);
    expect(isArabicLang('Arabic')).toBe(true);
    expect(isArabicLang('ar-SA')).toBe(true);

    expect(isPersianOrUrduLang('fa')).toBe(true);
    expect(isPersianOrUrduLang('fas')).toBe(true);
    expect(isPersianOrUrduLang('per')).toBe(true);
    expect(isPersianOrUrduLang('pes')).toBe(true);
    expect(isPersianOrUrduLang('ur')).toBe(true);
    expect(isPersianOrUrduLang('urd')).toBe(true);

    expect(isArabicLang('fa')).toBe(false);
    expect(isArabicLang('fas')).toBe(false);
    expect(isArabicLang('per')).toBe(false);
    expect(isArabicLang('ur')).toBe(false);
  });

  it('detects Persian subtitle text mislabeled as Arabic and allows real Arabic', () => {
    const persianSample =
      'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nمی‌تونی اندازه‌گیری کنی؟ این خیلی مهم است\nچرا اینجا نیستی؟\n';
    const arabicSample =
      'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nهل يمكنك قياس ذلك؟ هذا مهم جداً.\nلماذا لست هنا اليوم؟\n';

    expect(isLikelyPersianOrUrduText(persianSample)).toBe(true);
    expect(isLikelyPersianOrUrduText(arabicSample)).toBe(false);
  });

  it('sorts Arabic before Persian even when Persian appears first and prefers matching release', () => {
    const subs: RemoteSubtitle[] = [
      {
        id: 'fa-1',
        lang: 'fas',
        langLabel: 'فارسی (Persian)',
        url: 'https://example.com/Spider-Man.2024.1080p.WEB-DL.fa.srt',
        addonName: 'OpenSubtitles v3',
        isArabic: isArabicLang('fas'),
        isBest: false,
        matchScore: 0,
      },
      {
        id: 'ar-bluray',
        lang: 'ara',
        langLabel: 'العربية (Arabic)',
        url: 'https://example.com/Spider-Man.2024.720p.BluRay.ar.srt',
        addonName: 'OpenSubtitles v3',
        isArabic: isArabicLang('ara'),
        isBest: false,
        matchScore: 0,
      },
      {
        id: 'ar-webdl',
        lang: 'ara',
        langLabel: 'العربية (Arabic)',
        url: 'https://example.com/Spider-Man.2024.1080p.WEB-DL.YTS.ar.srt',
        addonName: 'OpenSubtitles v3',
        isArabic: isArabicLang('ara'),
        isBest: false,
        matchScore: 0,
      },
    ];

    const sorted = sortAndMarkSubtitles(subs, 'Spider-Man.2024.1080p.WEB-DL.x265-YTS');
    expect(sorted[0]?.id).toBe('ar-webdl');
    expect(sorted[0]?.isBest).toBe(true);
    expect(sorted[1]?.id).toBe('ar-bluray');
    expect(sorted[2]?.id).toBe('fa-1');
    expect(sorted[2]?.isArabic).toBe(false);
  });
});
