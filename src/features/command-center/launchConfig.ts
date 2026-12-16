import type { LaunchLink } from '@/db/types'

export const DEFAULT_WORK_LINKS: LaunchLink[] = [
  {
    id: 'blackboard',
    name: 'Blackboard HCMIU',
    subtitle: 'Cổng học tập & bài tập IU',
    url: 'https://blackboard.hcmiu.edu.vn/webapps/login/?new_loc=%2Fwebapps%2Fportal%2Fexecute%2FdefaultTab',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    subtitle: 'Hộp thư công việc & trường học',
    url: 'https://mail.google.com',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    subtitle: 'Trợ lý code & tra cứu nhanh',
    url: 'https://chatgpt.com',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    subtitle: 'Nghiên cứu & phân tích tài liệu',
    url: 'https://gemini.google.com',
  },
]

export const DEFAULT_BREAK_LINKS: LaunchLink[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: 'Video giải trí trong giờ nghỉ',
    url: 'https://youtube.com',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    subtitle: 'Mạng xã hội & tin nhắn',
    url: 'https://facebook.com',
  },
]

export const WORK_ACCENT_PALETTE = [
  'text-sky-500 border-sky-500/25 bg-sky-500/10',
  'text-rose-500 border-rose-500/25 bg-rose-500/10',
  'text-emerald-500 border-emerald-500/25 bg-emerald-500/10',
  'text-indigo-400 border-indigo-500/25 bg-indigo-500/10',
  'text-amber-500 border-amber-500/25 bg-amber-500/10',
  'text-cyan-500 border-cyan-500/25 bg-cyan-500/10',
]

export const BREAK_ACCENT_PALETTE = [
  'text-red-500 border-red-500/25 bg-red-500/10',
  'text-blue-500 border-blue-500/25 bg-blue-500/10',
  'text-violet-500 border-violet-500/25 bg-violet-500/10',
  'text-pink-500 border-pink-500/25 bg-pink-500/10',
]
