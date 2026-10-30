const fs = require('node:fs');
const path = require('node:path');
const profile = () => ({ id: 2, first_name: 'Демо', last_name: 'Ученик', email: 'demo.student@example.invalid',
  grade: 10, school: 'Учебный пример', city: 'Демонстрация', timezone_offset: 3,
  tutors_count: 1, total_lessons: 4, total_points: 120, total_earned: 120,
  linked_telegram: false, linked_vk: false, has_password: true, created_at: '2026-10-01T09:00:00+03:00' });

async function installDemo(page, source, assetDir, initial, issues, traffic) {
  const { mockApi } = require(path.join(source, 'e2e/fixtures/mockApi.cjs'));
  await mockApi(page, 'student');
  const state = { failure: initial === 'failure', submissions: [], uploads: [], completion: [], profile: profile(),
    notifications: { tg_enabled: false, vk_enabled: false, max_enabled: false, pre_lesson_enabled: true,
      pre_lesson_minutes: 15, homework_assigned_enabled: true, homework_graded_enabled: true, lesson_cancelled_enabled: true } };
  const hw = { id: 9101, subject: 'Математика', tutor_name: 'Демо Преподаватель',
    task: 'Решите уравнение 2x + 3 = 7. Приложите решение и проверку.',
    status: initial === 'checked' ? 'checked' : initial === 'completed' ? 'completed' : 'active',
    created_at: '2026-10-29T09:00:00+03:00', files: [], assignment_files: [],
    ...(initial === 'checked' ? { grade: 45, max_grade: 50, graded_comment: 'Верный ответ. Добавьте проверку подстановкой.' } : {}) };
  if (['completed', 'checked'].includes(initial)) hw.submission = { status: hw.status,
    text: '2x = 4, поэтому x = 2.', submitted_at: '2026-10-29T15:00:00+03:00',
    files: [{ id: 850, file_type: 'document', original_filename: 'Решение.pdf', uploaded_by: 'student' }] };
  const block = { id: 393, packet_id: 31, homework_id: hw.id, homework_task: hw.task, homework_status: hw.status,
    title: 'Линейные уравнения', subject: 'Математика', access: 'active', student_id: 2,
    student_name: 'Демо Ученик', completed_count: 0, total_count: 3,
    items: [
      { id: 61, source_type: 'yandex_disk', source_id: 'own-theory', title: 'Теория. Линейные уравнения', filename: 'Теория.pdf',
        content_type: 'application/pdf', section: 'theory', category: 'theory', folder_path: ['Линейные уравнения'], sort_order: 0, completed: false,
        open_url: '/api/learning-blocks/393/items/61/file', download_url: '/api/learning-blocks/393/items/61/file?disposition=attachment' },
      { id: 62, source_type: 'course_video', source_id: 'own-video', title: 'Видео. Решение уравнения', filename: 'Разбор.mp4',
        content_type: 'video/mp4', section: 'theory', category: 'video', folder_path: ['Линейные уравнения'], sort_order: 1, completed: false,
        open_url: '/api/learning-blocks/393/items/62/video-source', video_percent: 0 },
      { id: 63, source_type: 'yandex_disk', source_id: 'own-practice', title: 'Практика. Уравнение', filename: 'Практика.pdf',
        content_type: 'application/pdf', section: 'practice', category: 'practice', folder_path: ['Линейные уравнения'], sort_order: 2, completed: false,
        open_url: '/api/learning-blocks/393/items/63/file', download_url: '/api/learning-blocks/393/items/63/file?disposition=attachment' }
    ] };
  const lessons = [
    { id: 701, tutor_name: 'Демо Преподаватель', subject: 'Математика', start_time: '2026-10-30T16:00:00+03:00', end_time: '2026-10-30T17:00:00+03:00', status: 'scheduled',
      meeting_url: 'https://kiton.pw/__guide-meeting', board_url: 'https://kiton.pw/__guide-board' },
    { id: 700, tutor_name: 'Демо Преподаватель', subject: 'Математика', start_time: '2026-10-29T16:00:00+03:00', end_time: '2026-10-29T17:00:00+03:00', status: 'completed', notes: 'Разобрали линейные уравнения. Повторите проверку подстановкой.' }
  ];
  const matrix = { tutor_student_id: 1, tutor_id: 1, student_id: 2, student_name: 'Демо Ученик', tutor_name: 'Демо Преподаватель', subject: 'Математика',
    tasks: [1,2,3].map(n => ({ task_code: String(n), matrix_key: `ege2027:${n}`, exam_year: 2027, task_order: n })),
    exams: [{ id: 1, title: 'Учебный пробник', exam_year: 2027, month: '2026-10', duration_minutes: 40,
      tasks: { 'ege2027:1': 'correct', 'ege2027:2': 'correct', 'ege2027:3': 'mistake' } }] };
  const safeFallback = new Set(['/auth/2fa/status', '/auth/vk-notifications/status', '/auth/max/connection',
    '/auth/google/connection', '/auth/yandex/connection', '/auth/legal/consents', '/auth/sessions']);
  await page.route('**/api/**', async route => {
    const req = route.request(); const url = new URL(req.url()); const p = url.pathname.replace(/^\/api/, ''); const method = req.method();
    traffic.push({ method, path: p, fulfilledLocally: true });
    const json = (value, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) });
    if (p === '/health' && method === 'GET') return json({status:'ok',database:'connected'});
    if (p === '/activity/ping' && method === 'POST') return json({ok:true});
    if (p === '/auth/me') return json({ ...state.profile, role: 'student', entity_id: 2 });
    // An inert local placeholder satisfies the production client's bootstrap.
    // It is not a credential and every API request remains intercepted.
    if (p === '/auth/refresh' && method === 'POST') return json({access_token:'guide-demo-placeholder',token_type:'bearer',role:'student',user:{...state.profile,role:'student',entity_id:2}});
    if (p === '/auth/providers') return json({ telegram: { enabled: false }, google: { enabled: false }, vk: { enabled: false }, yandex: { enabled: false }, max: { enabled: false } });
    if (p === '/auth/google-connection' && method === 'GET') return json({connected:false,email:null,enabled:false});
    if (p === '/student/profile') {
      if (method === 'PATCH') Object.assign(state.profile, req.postDataJSON());
      return json(state.profile);
    }
    if (p === '/student/notification-settings') {
      if (method === 'PATCH') Object.assign(state.notifications, req.postDataJSON());
      return json(state.notifications);
    }
    if (p === '/student/homework') {
      if (state.failure) return json({ detail: 'Демонстрационная ошибка сети' }, 500);
      const rows = url.searchParams.get('status') === 'active' && hw.status !== 'active' ? [] : [hw];
      return json({ homework: rows, total: rows.length, page: Number(url.searchParams.get('page') || 1), page_size: Number(url.searchParams.get('page_size') || 20) });
    }
    if (p === '/student/homework/9101/upload' && method === 'POST') {
      const file = { id: 851 + state.uploads.length, file_type: 'document', original_filename: 'Решение.pdf', uploaded_by: 'student' };
      state.uploads.push(file); return json(file, 201);
    }
    if (p === '/student/homework/9101/submit' && method === 'POST') {
      const body = req.postDataJSON(); state.submissions.push(body);
      const files = [...(hw.submission?.files || []), ...state.uploads].filter((f, i, all) =>
        (body.attachment_ids || []).includes(f.id) && all.findIndex(other => other.id === f.id) === i);
      hw.status = 'completed'; block.homework_status = 'completed';
      hw.submission = { status: 'completed', text: body.notes, submitted_at: '2026-10-30T09:00:00+03:00', files };
      return json({ detail: 'ДЗ сдано' });
    }
    if (p === '/student/homework/9101/image-review') return json({ state: 'not_required' });
    if (p === '/student/dashboard') return json({ upcoming_today: [{ ...lessons[0], lesson_id: 701 }], upcoming_tomorrow: [], schedule_fallback: [],
      active_homework_count: hw.status === 'active' ? 1 : 0, recent_homework: [hw],
      balances: [{ tutor_id: 1, tutor_name: 'Демо Преподаватель', subject: 'Математика', balance_hours: 2, balance_rub: 3000 }],
      progress: { total_points: 120, average_grade: 45, homework_completion_pct: 80 } });
    if (p === '/learning-blocks') return json({ items: [block] });
    if (p === '/learning-blocks/catalog') return json({ items: block.items, yandex_sync: { configured: true, active_files: 3, missing_files: 0 } });
    if (/^\/learning-blocks\/393\/items\/\d+\/completion$/.test(p) && method === 'PUT') {
      const id = Number(p.split('/')[4]); const item = block.items.find(x => x.id === id); item.completed = Boolean(req.postDataJSON().completed);
      block.completed_count = block.items.filter(x => x.completed).length; state.completion.push(id); return json({ completed: item.completed });
    }
    if (/^\/learning-blocks\/393\/items\/\d+\/activity$/.test(p) && method === 'POST') return json({ opened: true, video_percent: 50, completed: false });
    if (p === '/learning-blocks/393/items/62/video-source') return json({ stream_url: 'https://kiton.pw/__guide-media/lesson.mp4' });
    if (/^\/learning-blocks\/393\/items\/(61|63)\/file$/.test(p) || /^\/homework-files\/850/.test(p))
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: fs.readFileSync(path.join(assetDir, 'theory.pdf')) });
    if (p === '/student/schedule') return json({ tutors: [{ id: 1, name: 'Демо Преподаватель', subject: 'Математика' }],
      lesson_times: [{ id: 1, tutor_id: 1, tutor_name: 'Демо Преподаватель', subject: 'Математика', day_of_week: 4, start_time: '16:00', duration: 60 }] });
    if (p === '/student/schedule/lessons') return json(lessons.filter(l => !url.searchParams.get('from') || l.start_time.slice(0,10) >= url.searchParams.get('from')));
    if (p === '/student/groups') return json({ groups: [{ id: 31, name: 'Учебная группа', subject: 'Математика', tutor_name: 'Демо Преподаватель', member_count: 3,
      schedule: [{ day_of_week: 4, start_time: '16:00', duration: 60 }] }] });
    if (p === '/student/balance') return json({ balances: [{ tutor_id: 1, tutor_name: 'Демо Преподаватель', subject: 'Математика', balance_minutes: 120, balance_hours: 2, balance_rub: 3000, hourly_rate: 1500 }] });
    if (p === '/student/balance/history') return json({ transactions: [
      { id: 1, date: '2026-10-29T13:00:00+03:00', source_type: 'payment', amount_rub: 4500, description: 'Демонстрационная оплата', operation_type: 'credit' },
      { id: 2, date: '2026-10-29T17:00:00+03:00', source_type: 'lesson', amount_rub: -1500, description: 'Учебное занятие', operation_type: 'debit' }
    ], total: 2, page: 1, page_size: 30 });
    if (p === '/student/progress') return json({ total_points: 120, total_earned: 120, total_homework: 5, checked_homework: 4, average_grade: 45,
      per_tutor: [{ tutor_id: 1, tutor_name: 'Демо Преподаватель', subject: 'Математика', points: 120, homework_count: 4 }] });
    if (p === '/student/progress/monthly') return json({ months: [{ year: 2026, month: 10, month_name: 'Октябрь', points: 120, homework_done: 4, lessons_completed: 4, average_grade: 45 }] });
    if (p === '/student/progress/grades') return json([{ homework_id: 9101, subject: 'Математика', task: hw.task, tutor_name: 'Демо Преподаватель', grade: 45,
      graded_comment: 'Верный ответ. Добавьте проверку.', graded_at: '2026-10-29T17:00:00+03:00' }]);
    if (p === '/student/mock-exams') return json({ matrices: [matrix] });
    if (method === 'GET' && safeFallback.has(p)) return route.fallback();
    issues.push({ type: 'fixture-contract', severity: 'stop', method, path: p, expected: 'Known locally fulfilled endpoint', actual: 'Unknown API blocked' });
    return route.abort('blockedbyclient');
  });
  return { state, hw, block };
}
module.exports = { installDemo };
