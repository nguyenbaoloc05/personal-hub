export interface LaunchItem {
  id: string
  name: string
  subtitle: string
  url: string
  shortcut?: string
  shortcutDigit?: '1' | '2' | '3' | '4'
  accent: string
}

export const WORK_LAUNCH_ITEMS: LaunchItem[] = [
  {
    id: 'blackboard',
    name: 'Blackboard HCMIU',
    subtitle: 'Cổng học tập & bài tập IU',
    url: 'https://blackboard.hcmiu.edu.vn/webapps/login/?new_loc=%2Fwebapps%2Fportal%2Fexecute%2FdefaultTab',
    shortcut: 'Alt+1',
    shortcutDigit: '1',
    accent: 'text-sky-500 border-sky-500/25 bg-sky-500/10',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    subtitle: 'Hộp thư công việc & trường học',
    url: 'https://mail.google.com',
    shortcut: 'Alt+2',
    shortcutDigit: '2',
    accent: 'text-rose-500 border-rose-500/25 bg-rose-500/10',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    subtitle: 'Trợ lý code & tra cứu nhanh',
    url: 'https://chatgpt.com',
    shortcut: 'Alt+3',
    shortcutDigit: '3',
    accent: 'text-emerald-500 border-emerald-500/25 bg-emerald-500/10',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    subtitle: 'Nghiên cứu & phân tích tài liệu',
    url: 'https://gemini.google.com',
    shortcut: 'Alt+4',
    shortcutDigit: '4',
    accent: 'text-indigo-400 border-indigo-500/25 bg-indigo-500/10',
  },
]

export const BREAK_LAUNCH_ITEMS: LaunchItem[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: 'Video giải trí trong giờ nghỉ',
    url: 'https://youtube.com',
    accent: 'text-red-500 border-red-500/25 bg-red-500/10',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    subtitle: 'Mạng xã hội & tin nhắn',
    url: 'https://facebook.com',
    accent: 'text-blue-500 border-blue-500/25 bg-blue-500/10',
  },
]
