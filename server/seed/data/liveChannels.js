// Only channels that may legally be re-streamed. NASA video is generally public domain
// (US government work). Admins manage this list from the panel in Phase 7.
export const LIVE_CHANNELS = [
  {
    id: 'nasa-public',
    name: 'NASA TV Public',
    category: 'Science',
    language: 'English',
    age: 'U',
    description: 'Live coverage of space missions, launches, spacewalks and science programmes.',
    streamUrl: 'https://ntv1.akamaized.net/hls/live/2014075/NASA-NTV1-HLS/master.m3u8',
    license: 'Public Domain - NASA',
    palette: ['#1d3f8f', '#05091a'],
  },
  {
    id: 'nasa-media',
    name: 'NASA TV Media',
    category: 'Science',
    language: 'English',
    age: 'U',
    description: 'NASA media channel with mission feeds and raw footage.',
    streamUrl: 'https://ntv2.akamaized.net/hls/live/2013923/NASA-NTV2-HLS/master.m3u8',
    license: 'Public Domain - NASA',
    palette: ['#8f2a1d', '#1a0705'],
  },
  {
    id: 'stream-test',
    name: 'Stream Test Channel',
    category: 'Test',
    language: 'English',
    age: 'U',
    description: 'A live technical test signal, useful for checking that live streaming works on your device.',
    streamUrl: 'https://demo.unified-streaming.com/k8s/live/stable/live.isml/.m3u8',
    license: 'Public demo stream - Unified Streaming',
    palette: ['#2a7d5c', '#05140e'],
  },
];
