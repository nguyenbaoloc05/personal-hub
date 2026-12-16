import { addDaysToKey, getTodayKey } from '@/lib/date'
import { createId } from '@/lib/utils'
import { db } from './database'
import type { Course, PomodoroSession, Task } from './types'

export async function seedSampleData(): Promise<{
  coursesAdded: number
  tasksAdded: number
  sessionsAdded: number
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

  await db.transaction('rw', db.courses, db.tasks, db.pomodoroSessions, async () => {
    await db.courses.bulkPut(courses)
    await db.tasks.bulkPut(tasks)
    await db.pomodoroSessions.bulkPut(sessions)
  })

  return {
    coursesAdded: courses.length,
    tasksAdded: tasks.length,
    sessionsAdded: sessions.length,
  }
}
