import { addDaysToKey, getTodayKey } from '@/lib/date'
import { createId } from '@/lib/utils'
import { db } from './database'
import type { Course, PomodoroSession, ScratchpadNote, Task, TimeBlock } from './types'

function formatMinutesAsHHMM(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 55, Math.max(0, Math.round(totalMinutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export async function seedSampleData(): Promise<{
  coursesAdded: number
  tasksAdded: number
  sessionsAdded: number
  timeBlocksAdded: number
  notesAdded: number
}> {
  const today = getTodayKey()
  const now = Date.now()

  const courseWebId = createId()
  const courseAlgoId = createId()
  const courseAiId = createId()

  const courses: Course[] = [
    {
      id: courseWebId,
      name: 'Đồ án Web Quản lý Cá nhân',
      code: 'DA-WEB',
      type: 'Đồ án',
      color: 'indigo',
      deadline: addDaysToKey(today, 9),
      progressMode: 'auto',
      manualProgress: 65,
      milestones: [
        { id: createId(), title: 'Thiết kế schema IndexedDB (Dexie)', completed: true },
        { id: createId(), title: 'Hoàn thiện UI Dark/Light mode & Quick Capture', completed: true },
        { id: createId(), title: 'Tích hợp Pomodoro Focus Mode & âm thanh', completed: false },
        { id: createId(), title: 'Viết báo cáo và kiểm thử responsive', completed: false },
      ],
      notes: 'Ưu tiên UX tối giản, không dùng backend, dữ liệu lưu local 100%.',
      createdAt: now - 6 * 86_400_000,
      updatedAt: now,
    },
    {
      id: courseAlgoId,
      name: 'Cấu trúc Dữ liệu & Giải thuật',
      code: 'IT3011',
      type: 'Môn học',
      color: 'emerald',
      deadline: addDaysToKey(today, 3),
      progressMode: 'auto',
      manualProgress: 75,
      milestones: [
        { id: createId(), title: 'Ôn tập Cây nhị phân & Heap', completed: true },
        { id: createId(), title: 'Luyện tập Đồ thị (BFS/DFS/Dijkstra)', completed: true },
        { id: createId(), title: 'Giải đề thi thử Quy hoạch động', completed: false },
      ],
      notes: 'Thi cuối kỳ tập trung vào phần đồ thị và quy hoạch động.',
      createdAt: now - 10 * 86_400_000,
      updatedAt: now,
    },
    {
      id: courseAiId,
      name: 'Nhập môn Học máy (Machine Learning)',
      code: 'IT4409',
      type: 'Môn học',
      color: 'amber',
      deadline: addDaysToKey(today, 14),
      progressMode: 'manual',
      manualProgress: 45,
      milestones: [
        { id: createId(), title: 'Hoàn thành Lab Linear & Logistic Regression', completed: true },
        { id: createId(), title: 'Đọc slide Decision Tree & Random Forest', completed: false },
      ],
      notes: 'Cần chuẩn bị notebook thực hành Kaggle trước buổi seminar.',
      createdAt: now - 12 * 86_400_000,
      updatedAt: now,
    },
  ]

  const task1Id = createId()
  const task2Id = createId()
  const task3Id = createId()
  const task4Id = createId()
  const task5Id = createId()
  const task6Id = createId()

  const tasks: Task[] = [
    {
      id: task1Id,
      title: 'Hoàn thiện báo cáo chương 2 Đồ án Web',
      notes: 'Bổ sung sơ đồ kiến trúc Dexie và ảnh chụp giao diện mobile.',
      category: 'Đồ án',
      priority: 'P1',
      dueDate: today,
      completed: false,
      completedAt: null,
      subtasks: [
        { id: createId(), title: 'Vẽ sơ đồ lược đồ dữ liệu', completed: true },
        { id: createId(), title: 'Mô tả luồng Quick Capture & Pomodoro', completed: false },
        { id: createId(), title: 'Rà soát lỗi chính tả và định dạng', completed: false },
      ],
      courseId: courseWebId,
      completedPomodoros: 3,
      createdAt: now - 2 * 86_400_000,
      updatedAt: now,
    },
    {
      id: task2Id,
      title: 'Giải 5 bài đồ thị Dijkstra & MST',
      notes: 'Luyện cài đặt bằng Priority Queue trong 45 phút.',
      category: 'Học tập',
      priority: 'P1',
      dueDate: today,
      completed: false,
      completedAt: null,
      subtasks: [
        { id: createId(), title: 'Ôn lại template Dijkstra', completed: true },
        { id: createId(), title: 'Giải 3 bài trung bình trên LeetCode', completed: false },
      ],
      courseId: courseAlgoId,
      completedPomodoros: 2,
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: task3Id,
      title: 'Chuẩn bị slide demo tiến độ tuần này',
      notes: 'Tóm tắt 5 slide ngắn gọn cho buổi họp nhóm.',
      category: 'Công việc',
      priority: 'P2',
      dueDate: addDaysToKey(today, 2),
      completed: false,
      completedAt: null,
      subtasks: [
        { id: createId(), title: 'Tổng hợp kết quả sprint', completed: true },
        { id: createId(), title: 'Liệt kê rủi ro & kế hoạch tuần tới', completed: false },
      ],
      courseId: null,
      completedPomodoros: 1,
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: task4Id,
      title: 'Đọc chương Random Forest & Gradient Boosting',
      notes: 'Ghi chú lại ưu nhược điểm và các siêu tham số chính.',
      category: 'Học tập',
      priority: 'P2',
      dueDate: addDaysToKey(today, 4),
      completed: false,
      completedAt: null,
      subtasks: [],
      courseId: courseAiId,
      completedPomodoros: 0,
      createdAt: now - 3 * 86_400_000,
      updatedAt: now,
    },
    {
      id: task5Id,
      title: 'Sắp xếp lại danh sách sách cần đọc tháng này',
      notes: 'Ý tưởng lưu nhanh vào Inbox để xử lý cuối tuần.',
      category: 'Cá nhân',
      priority: 'P3',
      dueDate: null,
      completed: false,
      completedAt: null,
      subtasks: [],
      courseId: null,
      completedPomodoros: 0,
      createdAt: now - 4 * 86_400_000,
      updatedAt: now,
    },
    {
      id: task6Id,
      title: 'Thiết lập repo & cấu trúc thư mục dự án',
      notes: 'Đã hoàn tất Vite + Tailwind + Dexie.',
      category: 'Đồ án',
      priority: 'P2',
      dueDate: addDaysToKey(today, -1),
      completed: true,
      completedAt: now - 86_400_000,
      subtasks: [{ id: createId(), title: 'Tạo GEMINI.md quy ước dự án', completed: true }],
      courseId: courseWebId,
      completedPomodoros: 2,
      createdAt: now - 5 * 86_400_000,
      updatedAt: now - 86_400_000,
    },
  ]

  const sessions: PomodoroSession[] = [
    {
      id: createId(),
      taskId: task1Id,
      taskTitleSnapshot: 'Hoàn thiện báo cáo chương 2 Đồ án Web',
      courseId: courseWebId,
      categorySnapshot: 'Đồ án',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      completedAt: now - 2 * 3_600_000,
      dateKey: today,
    },
    {
      id: createId(),
      taskId: task2Id,
      taskTitleSnapshot: 'Giải 5 bài đồ thị Dijkstra & MST',
      courseId: courseAlgoId,
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      completedAt: now - 3_600_000,
      dateKey: today,
    },
    {
      id: createId(),
      taskId: task1Id,
      taskTitleSnapshot: 'Hoàn thiện báo cáo chương 2 Đồ án Web',
      courseId: courseWebId,
      categorySnapshot: 'Đồ án',
      mode: 'focus',
      plannedMinutes: 50,
      actualMinutes: 50,
      completedAt: now - 86_400_000,
      dateKey: addDaysToKey(today, -1),
    },
    {
      id: createId(),
      taskId: task3Id,
      taskTitleSnapshot: 'Chuẩn bị slide demo tiến độ tuần này',
      courseId: null,
      categorySnapshot: 'Công việc',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      completedAt: now - 2 * 86_400_000,
      dateKey: addDaysToKey(today, -2),
    },
    {
      id: createId(),
      taskId: task2Id,
      taskTitleSnapshot: 'Giải 5 bài đồ thị Dijkstra & MST',
      courseId: courseAlgoId,
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: 50,
      actualMinutes: 50,
      completedAt: now - 3 * 86_400_000,
      dateKey: addDaysToKey(today, -3),
    },
  ]

  // Historical focus sessions across the past 12 weeks for rich Heatmap & Streak demo
  const historicalOffsets: Array<{ daysAgo: number; minutes: number; label: string }> = [
    { daysAgo: 1, minutes: 25, label: 'Deep Work: Đồ án Web' },
    { daysAgo: 2, minutes: 50, label: 'Ôn tập Cấu trúc Dữ liệu' },
    { daysAgo: 3, minutes: 25, label: 'Luyện tập Quy hoạch động' },
    { daysAgo: 4, minutes: 75, label: 'Code module IndexedDB' },
    { daysAgo: 6, minutes: 45, label: 'Đọc tài liệu Machine Learning' },
    { daysAgo: 8, minutes: 90, label: 'Sprint hoàn thiện UI' },
    { daysAgo: 9, minutes: 60, label: 'Giải bài tập thuật toán' },
    { daysAgo: 11, minutes: 35, label: 'Review slide seminar' },
    { daysAgo: 14, minutes: 80, label: 'Thiết kế hệ thống' },
    { daysAgo: 16, minutes: 65, label: 'Lab Linear Regression' },
    { daysAgo: 19, minutes: 50, label: 'Ôn thi giữa kỳ' },
    { daysAgo: 22, minutes: 95, label: 'Deep Work: Đồ án' },
    { daysAgo: 25, minutes: 40, label: 'Nghiên cứu React 19' },
    { daysAgo: 30, minutes: 70, label: 'Luyện đề thuật toán' },
    { daysAgo: 34, minutes: 100, label: 'Build prototype MVP' },
    { daysAgo: 41, minutes: 60, label: 'Học TypeScript nâng cao' },
    { daysAgo: 48, minutes: 45, label: 'Đọc paper AI' },
    { daysAgo: 55, minutes: 85, label: 'Code đồ án môn học' },
    { daysAgo: 63, minutes: 60, label: 'Chuẩn bị đề cương' },
    { daysAgo: 72, minutes: 50, label: 'Tổng hợp tài liệu học kỳ' },
  ]

  for (const h of historicalOffsets) {
    sessions.push({
      id: createId(),
      taskId: null,
      taskTitleSnapshot: h.label,
      courseId: courseWebId,
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: h.minutes,
      actualMinutes: h.minutes,
      completedAt: now - h.daysAgo * 86_400_000,
      dateKey: addDaysToKey(today, -h.daysAgo),
    })
  }

  const nowDate = new Date()
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes()
  const block1Start = Math.max(0, nowMinutes - 15)
  const block1End = Math.min(23 * 60 + 40, Math.max(block1Start + 30, nowMinutes + 45))
  const block2Start = Math.min(23 * 60 + 42, block1End + 15)
  const block2End = Math.min(23 * 60 + 55, block2Start + 60)

  const timeBlocks: TimeBlock[] = [
    {
      id: createId(),
      dateKey: today,
      title: 'Deep Work: Hoàn thiện báo cáo Đồ án Web',
      startTime: formatMinutesAsHHMM(block1Start),
      endTime: formatMinutesAsHHMM(block1End),
      category: 'Đồ án',
      createdAt: now - 3_600_000,
      updatedAt: now,
    },
  ]

  if (block2End > block2Start + 5) {
    timeBlocks.push({
      id: createId(),
      dateKey: today,
      title: 'Luyện giải 5 bài Đồ thị (Dijkstra & MST)',
      startTime: formatMinutesAsHHMM(block2Start),
      endTime: formatMinutesAsHHMM(block2End),
      category: 'Học tập',
      createdAt: now - 3_000_000,
      updatedAt: now,
    })
  }

  const scratchpadNotes: ScratchpadNote[] = [
    {
      id: createId(),
      content: 'npm run build && git status -sb\n# Verify TypeScript + Vite bundle before push',
      createdAt: now - 1_800_000,
      updatedAt: now - 1_200_000,
    },
    {
      id: createId(),
      content: 'https://dexie.org/docs/Version/Version.stores()\nLuôn tăng db.version() khi thêm bảng mới vào IndexedDB.',
      createdAt: now - 600_000,
      updatedAt: now - 300_000,
    },
  ]

  await db.transaction(
    'rw',
    [db.courses, db.tasks, db.pomodoroSessions, db.timeBlocks, db.scratchpadNotes],
    async () => {
      await db.courses.bulkPut(courses)
      await db.tasks.bulkPut(tasks)
      await db.pomodoroSessions.bulkPut(sessions)
      await db.timeBlocks.bulkPut(timeBlocks)
      await db.scratchpadNotes.bulkPut(scratchpadNotes)
    },
  )

  return {
    coursesAdded: courses.length,
    tasksAdded: tasks.length,
    sessionsAdded: sessions.length,
    timeBlocksAdded: timeBlocks.length,
    notesAdded: scratchpadNotes.length,
  }
}
