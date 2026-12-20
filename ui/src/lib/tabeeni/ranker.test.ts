// SPDX-License-Identifier: MIT OR Apache-2.0

import { describe, expect, it } from 'vitest';
import { infoHashToMagnet, isFakeConfigMessage, rankStremioStreams } from './ranker';

describe('ranker', () => {
  it('excludes fake configuration messages such as Jackettio', () => {
    expect(isFakeConfigMessage('Jackettio | Kindly configure this addon to use it')).toBe(true);
    expect(isFakeConfigMessage('Invalid token — please configure this addon')).toBe(true);

    const ranked = rankStremioStreams([
      {
        addonName: 'Jackettio',
        stream: {
          name: 'Jackettio',
          title: 'Kindly configure this addon with your Debrid API key',
          url: 'https://jackettio.elfhosted.com/configure',
        },
      },
      {
        addonName: 'Torrentio',
        stream: {
          name: 'Torrentio\n1080p',
          title: 'Movie.2024.1080p.WEB-DL\n👤 42 💾 2.5 GB',
          infoHash: '0123456789abcdef0123456789abcdef01234567',
        },
      },
    ]);

    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.addonName).toBe('Torrentio');
    expect(ranked[0]?.autoBestPick).toBe(true);
  });

  it('sorts Cached -> Quality -> Seeders -> Size and marks Auto Best Pick', () => {
    const ranked = rankStremioStreams([
      {
        addonName: 'Torrentio',
        stream: {
          name: 'Torrentio 1080p',
          title: 'Film.1080p 👤 150 💾 3.2 GB',
          infoHash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        },
      },
      {
        addonName: 'MediaFusion',
        stream: {
          name: 'MediaFusion [RD+] 4K',
          title: 'Film.2160p ⚡ Cached 👤 40 💾 18.0 GB',
          infoHash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        },
      },
      {
        addonName: 'Comet',
        stream: {
          name: 'Comet [RD+] 1080p',
          title: 'Film.1080p Cached 👤 90 💾 4.5 GB',
          infoHash: 'cccccccccccccccccccccccccccccccccccccccc',
        },
      },
    ]);

    expect(ranked).toHaveLength(3);
    expect(ranked[0]?.addonName).toBe('MediaFusion');
    expect(ranked[0]?.cached).toBe(true);
    expect(ranked[0]?.quality).toBe('4K');
    expect(ranked[0]?.autoBestPick).toBe(true);
    expect(ranked[1]?.addonName).toBe('Comet');
    expect(ranked[2]?.addonName).toBe('Torrentio');
  });

  it('converts infoHash to magnet URI', () => {
    const m = infoHashToMagnet('abcdef1234567890abcdef1234567890abcdef12', 'Test Movie');
    expect(m).toContain('magnet:?xt=urn:btih:abcdef1234567890abcdef1234567890abcdef12');
    expect(m).toContain('dn=Test%20Movie');
  });

  it('demotes foreign dubbed streams when originalLanguage is en', () => {
    const ranked = rankStremioStreams(
      [
        {
          addonName: 'Torrentio',
          stream: {
            name: 'Torrentio 4K',
            title: 'Spider.Man.2024.2160p.Hindi.Dubbed.WEB-DL 👤 500 💾 12.0 GB',
            infoHash: '1111111111111111111111111111111111111111',
          },
        },
        {
          addonName: 'Torrentio',
          stream: {
            name: 'Torrentio 1080p',
            title: 'Spider.Man.2024.1080p.WEB-DL.x265 👤 120 💾 3.5 GB',
            infoHash: '2222222222222222222222222222222222222222',
          },
        },
      ],
      'en',
    );
    expect(ranked[0]?.infoHash).toBe('2222222222222222222222222222222222222222');
  });

  it('heavily penalizes Russian Cyrillic/tracker releases and giant low-seeder remuxes', () => {
    const ranked = rankStremioStreams(
      [
        {
          addonName: 'Torrentio',
          stream: {
            name: 'Torrentio 4K',
            title: 'Игра престолов House.of.the.Dragon.S01E01.2160p.BDRemux.LostFilm.RUS 👤 50 💾 52.0 GB',
            infoHash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          },
        },
        {
          addonName: 'Torrentio',
          stream: {
            name: 'Torrentio 4K',
            title: 'House.of.the.Dragon.S01E01.2160p.BDRemux.AV1 👤 5 💾 48.0 GB',
            infoHash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          },
        },
        {
          addonName: 'Torrentio',
          stream: {
            name: 'Torrentio 1080p',
            title: 'House.of.the.Dragon.S01E01.1080p.WEB-DL.x264 👤 180 💾 3.1 GB',
            infoHash: 'cccccccccccccccccccccccccccccccccccccccc',
          },
        },
      ],
      'en',
      { season: 1, episode: 1, year: '2022' },
    );
    expect(ranked[0]?.infoHash).toBe('cccccccccccccccccccccccccccccccccccccccc');
    expect(ranked[2]?.infoHash).toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  });

  it('penalizes wrong season and wrong year in TV results', () => {
    const ranked = rankStremioStreams(
      [
        {
          addonName: 'Torrentio',
          stream: {
            name: 'Torrentio 1080p',
            title: 'Doctor.Who.2023.S01E01.1080p.WEB-DL 👤 200 💾 2.8 GB',
            infoHash: 'dddddddddddddddddddddddddddddddddddddddd',
          },
        },
        {
          addonName: 'Torrentio',
          stream: {
            name: 'Torrentio 1080p',
            title: 'Doctor.Who.2005.S05E01.1080p.BluRay.x264 👤 95 💾 2.4 GB',
            infoHash: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
          },
        },
      ],
      'en',
      { season: 5, episode: 1, year: '2005' },
    );
    expect(ranked[0]?.infoHash).toBe('eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee');
  });
});
