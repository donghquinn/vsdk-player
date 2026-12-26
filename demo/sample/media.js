// The sample recording, encoded for the web from record.mov (see README).
const M = '/media';

export const VIDEO = {
  id: 'record',
  title: 'AI Company — App walkthrough',
  channel: 'AI Company',
  channelNote: 'Product demo',
  uploaded: 'Dec 27, 2026',
  poster: `${M}/record-poster.jpg`,
  // Three real renditions: the Quality menu switches between them.
  sources: [
    { src: `${M}/record-1080p.mp4`, label: '1080p', default: true },
    { src: `${M}/record-720p.mp4`, label: '720p' },
    { src: `${M}/record-480p.mp4`, label: '480p' },
  ],
  tracks: [
    { src: `${M}/record-en.vtt`, srclang: 'en', label: 'English' },
    { src: `${M}/record-ko.vtt`, srclang: 'ko', label: '한국어' },
  ],
  description:
    'A quick tour of the AI Company desktop app: the office dashboard, connecting AI models, managing AI employees and following work on the task board.',
  chapters: [
    { start: 0, title: 'Office dashboard', thumb: `${M}/chapter-0.5.jpg` },
    { start: 2, title: 'Connection settings', thumb: `${M}/chapter-2.5.jpg` },
    { start: 5.2, title: 'Choosing an AI model', thumb: `${M}/chapter-5.5.jpg` },
    { start: 13.7, title: 'Staff management', thumb: `${M}/chapter-14.2.jpg` },
    { start: 15, title: "Editing Code's profile", thumb: `${M}/chapter-16.jpg` },
    { start: 19.1, title: "Lumi's profile", thumb: `${M}/chapter-19.5.jpg` },
    { start: 22.1, title: 'Task board', thumb: `${M}/chapter-23.jpg` },
  ],
};
