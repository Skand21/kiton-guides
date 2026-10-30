// Actions use accessible controls from the verified UI. Missing controls stop
// recording; do not add silent positional/fallback clicks when the UI changes.
async function action(key, c) {
  const f = () => c.page.frame({ name: 'kiton-guide-app' });
  // Accessible icon names may precede the visible text in Ant Design.
  const role = (name, text) => f().getByRole(name, { name: new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$') });
  const text = value => f().getByText(value, { exact: false }).first();
  const check = async value => c.expect(text(value)).toBeVisible();
  const show = async locator => { await locator.scrollIntoViewIfNeeded(); await c.expect(locator).toBeVisible(); };
  const click = locator => c.click(locator);
  const nav = async route => { await c.go(route); await c.expect(f().locator('.kiton-app-shell')).toBeVisible(); };
  const detail = () => role('dialog', 'Математика');
  const own = () => role('region', 'Моё решение');
  const modal = () => f().getByRole('dialog').last();
  switch (key) {
    case 'login-open':
      await c.go('/login');
      await c.expect(role('button', 'Войти')).toBeVisible();
      if (await role('button', 'Только необходимые').isVisible()) await click(role('button', 'Только необходимые'));
      break;
    case 'login-email':
      await show(f().getByPlaceholder('Email', { exact: true }));
      await c.expect(f().getByPlaceholder('Email', { exact: true })).toHaveValue('');
      await c.expect(f().getByPlaceholder('Пароль', { exact: true })).toHaveValue('');
      break;
    case 'login-telegram':
      await click(f().getByRole('tab', {name:/Telegram$/}));
      await check('Telegram использует активную сессию браузера');
      break; // Never click the external sign-in widget.
    case 'login-register':
      await click(role('link', 'Зарегистрируйтесь'));
      await c.expect(f().getByTestId('register-role-student')).toBeVisible();
      break;
    case 'login-role':
      await click(f().getByTestId('register-role-student'));
      await c.expect(f().getByPlaceholder('Email', { exact: true })).toBeVisible();
      await c.expect(f().getByPlaceholder('Email', { exact: true })).toHaveValue('');
      break;
    case 'login-boundary':
      await c.go('/login'); await c.expect(role('button', 'Войти')).toBeVisible(); break;
    case 'home': await nav('/student'); await check('Моя учёба'); break;
    case 'mobile-bottom':
      await c.expect(f().locator('.kiton-mobile-bottom-nav')).toBeVisible();
      await click(f().locator('.kiton-mobile-bottom-nav').getByText('Задания', { exact: true }));
      await c.expect(role('radiogroup', 'Задания и материалы')).toBeVisible(); break;
    case 'mobile-menu': await click(role('button', 'Открыть меню')); await c.expect(f().locator('.ant-drawer')).toBeVisible(); break;
    case 'mobile-groups': await c.expect(f().locator('.ant-drawer').getByText('Группы', { exact: true })).toBeVisible();
      await c.expect(f().locator('.ant-drawer').getByText('Настройки', { exact: true })).toBeVisible(); break;
    case 'mobile-close': await click(f().locator('.ant-drawer').getByRole('button', { name: 'Закрыть',exact:true }));
      await c.expect(f().locator('.ant-drawer-open')).toHaveCount(0); await c.expect(role('button','Открыть меню')).toBeVisible(); break;
    case 'home-open-task':
      await click(f().getByRole('button', { name: /^Открыть задание/ }));
      await c.expect(detail()).toContainText('2x + 3 = 7');
      c.expect(new URL(f().url()).searchParams.get('homework')).toBe('9101'); break;
    case 'task-close': await f().press('body', 'Escape'); await c.expect(detail()).toBeHidden(); break;
    case 'materials-tab':
      await click(role('radio', 'Материалы'));
      await c.expect(role('region', 'Домашние задания к материалам')).toBeVisible(); break;
    case 'materials-task':
      await click(role('region', 'Домашние задания к материалам').getByRole('link', { name: 'Сдать решение', exact: true }));
      await c.expect(role('dialog', 'Сдать домашнее задание')).toBeVisible();
      c.expect(new URL(f().url()).searchParams.get('homework')).toBe('9101'); break;
    case 'task-context': await c.expect(modal()).toContainText('2x + 3 = 7'); break;
    case 'materials-open': await nav('/student/materials?section=todo'); await click(role('radio', 'Материалы'));
      await c.expect(role('heading', 'Линейные уравнения')).toBeVisible(); break;
    case 'materials-folder': await click(role('button', 'Продолжить'));
      await c.expect(role('button', 'Открыть Теория. Линейные уравнения')).toBeVisible(); break;
    case 'theory-preview': await click(role('button', 'Открыть Теория. Линейные уравнения'));
      await c.expect(role('region', 'Страницы PDF: Теория. Линейные уравнения')).toBeVisible();
      await c.expect(modal().locator('canvas').first()).toBeVisible(); break;
    case 'theory-close': await f().press('body', 'Escape'); await c.expect(f().getByRole('dialog')).toHaveCount(0); break;
    case 'video-preview':
      await click(role('button', 'Открыть Видео. Решение уравнения'));
      await c.expect(f().locator('video')).toBeVisible();
      await c.expect.poll(() => f().locator('video').evaluate(el => el.readyState)).toBeGreaterThanOrEqual(2);
      await click(f().locator('video'));
      await c.expect.poll(() => f().locator('video').evaluate(el => el.currentTime)).toBeGreaterThan(0.3); break;
    case 'video-close': await f().press('body', 'Escape'); await c.expect(f().locator('video')).toHaveCount(0); break;
    case 'material-complete':
      // Show the ordinary direct path from the PDF hover to its completion
      // action after BUG-002. Never route via a neutral edge or force a click.
      await f().getByRole('button', { name: 'Открыть Теория. Линейные уравнения', exact: true }).hover();
      await c.expect(f().getByRole('dialog', { name: 'Предпросмотр Теория. Линейные уравнения', exact: true })).toBeVisible();
      await click(f().getByRole('button', { name: /Теория\. Линейные уравнения:.*Отметить выполненным/ }));
      await c.expect(f().getByRole('button', { name: /Теория\. Линейные уравнения: выполнено.*Снять отметку/ })).toBeVisible(); break;
    case 'submit-open': await nav('/student/materials?section=todo'); await click(role('button', 'Сдать решение'));
      await c.expect(role('dialog', 'Сдать домашнее задание')).toBeVisible(); break;
    case 'submit-context': await c.expect(modal()).toContainText('2x + 3 = 7');
      await c.expect(role('button', 'Отправить решение')).toBeDisabled(); break;
    case 'submit-text': await show(f().getByLabel('Решение или комментарий'));
      await f().getByLabel('Решение или комментарий').pressSequentially('2x = 4, x = 2. Проверка: 2 · 2 + 3 = 7.', { delay: c.preflight ? 1 : 60 });
      await c.expect(f().getByLabel('Решение или комментарий')).toHaveValue(/x = 2/); break;
    case 'submit-file': {
      const picker = c.page.waitForEvent('filechooser');
      await click(f().getByText('Перетащите файлы или нажмите для выбора', { exact: true }));
      await (await picker).setFiles(c.assets + '/Решение.pdf');
      await c.expect(modal()).toContainText('Решение.pdf'); break;
    }
    case 'submit-send': await click(role('button', 'Отправить решение'));
      await c.expect(own()).toContainText('x = 2'); c.expect(c.fixture.state.submissions.length).toBe(1); break;
    case 'submit-confirm': await show(own()); await c.expect(own()).toContainText('На проверке');
      await c.expect(own()).toContainText('Решение.pdf'); break;
    case 'own-open': await nav('/student/materials?section=todo'); await click(role('radio', 'История'));
      await click(role('button', 'Открыть домашнее задание: Математика')); await c.expect(own()).toBeVisible(); break;
    case 'own-check': await show(own()); await c.expect(own()).toContainText('Решение.pdf');
      await c.expect(own()).toContainText('Отправлено'); await c.expect(own()).toContainText('На проверке'); break;
    case 'own-supplement': await click(role('button', 'Дополнить решение')); await c.expect(modal()).toContainText('Ранее отправленные файлы сохранятся'); break;
    case 'own-edit': await f().getByLabel('Решение или комментарий').fill('2x = 4, x = 2. Добавлена проверка: 2 · 2 + 3 = 7.');
      await c.expect(f().getByLabel('Решение или комментарий')).toHaveValue(/Добавлена проверка/); break;
    case 'own-send': await click(role('button', 'Отправить дополнение')); await c.expect(own()).toContainText('Добавлена проверка'); break;
    case 'own-confirm': await show(own()); await c.expect(own()).toContainText('Решение.pdf');
      c.expect(c.fixture.state.submissions[0].attachment_ids).toEqual([850]); break;
    case 'history-open': await nav('/student/materials?section=todo'); await click(role('radio', 'История'));
      await c.expect(role('radio', 'История')).toBeChecked(); break;
    case 'checked-open': await click(role('button', 'Открыть домашнее задание: Математика'));
      await c.expect(detail()).toContainText('Оценка: 45'); await c.expect(detail()).toContainText('Добавьте проверку'); break;
    case 'checked-lock': await c.expect(detail().getByRole('button', { name: /Сдать решение|Дополнить решение/ })).toHaveCount(0); break;
    case 'returned-state':
      c.fixture.hw.status = 'active'; c.fixture.hw.grade = null; c.fixture.hw.graded_comment = 'Возвращено на доработку: добавьте проверку.';
      c.fixture.block.homework_status = 'active';
      await nav('/student/materials?section=todo'); await c.expect(role('button', 'Сдать решение')).toBeVisible(); break;
    case 'returned-open': await click(role('button', 'Сдать решение')); await c.expect(modal()).toContainText('2x + 3 = 7'); break;
    case 'schedule-open': await nav('/student/schedule'); await check('Демо Преподаватель'); await c.expect(role('link', 'Подключиться').first()).toBeVisible(); break;
    case 'schedule-calendar':
      if (c.device === 'desktop') { await click(role('radio', 'Календарь')); await c.expect(role('region', 'Календарь занятий')).toBeVisible();
        await click(role('button', 'Следующая неделя')); await click(role('button', 'Сегодня')); }
      else { await show(f().locator('.student-schedule-next')); await c.expect(f().locator('.student-schedule-next')).toContainText('16:00'); }
      break;
    case 'schedule-history':
      if (c.device === 'desktop') await click(role('radiogroup', 'Вид расписания').getByRole('radio',{name:/Список$/}));
      await click(role('button', 'Прошедшие занятия')); await show(text('Разобрали линейные уравнения')); break;
    case 'schedule-join': {
      const next = c.page.context().waitForEvent('page'); await click(role('link', 'Подключиться').first());
      c.popup = await next; await c.popup.waitForLoadState('domcontentloaded');
      await c.expect(c.popup.getByRole('heading', { name: 'Демонстрационный созвон' })).toBeVisible();
      await c.popup.locator('#caption').evaluate((el,value)=>{el.textContent=value;},await c.page.locator('#caption').innerText());
      c.popupStarted = c.elapsed(); break;
    }
    case 'schedule-popup': await c.expect(c.popup.getByText('Это собственный учебный образец, реальный звонок не начат.')).toBeVisible(); break;
    case 'schedule-return': c.popupEnded = c.elapsed(); await c.popup.close(); await c.page.bringToFront();
      await c.expect(role('link', 'Подключиться').first()).toBeVisible(); break;
    case 'progress-open': await nav('/student/progress'); await check('Текущее звание'); break;
    case 'progress-points': await show(text('Сейчас их нельзя обменять')); break;
    case 'progress-exams': await click(f().getByRole('button', { name: /ЕГЭ-успеваемость/ }));
      await show(text('Учебный пробник')); break;
    case 'progress-grades': await show(text('Последние оценки')); await check('Добавьте проверку'); break;
    case 'progress-subjects': await click(f().getByRole('button', {name:/Разбивка по предметам$/}));
      await c.page.waitForTimeout(600); await show(text('4 ДЗ'));
      await c.page.mouse.move(c.page.viewportSize().width-50,400,{steps:8});
      await c.page.mouse.wheel(0,260); await c.page.waitForTimeout(350);
      await c.expect(text('4 ДЗ')).toBeInViewport({ratio:0.98}); break;
    case 'balance-open': await nav('/student/balance'); await check('История операций'); break;
    case 'balance-amount': await show(text('Демо Преподаватель')); await check('3'); break;
    case 'balance-history': await show(text('Демонстрационная оплата')); await check('Учебное занятие'); break;
    case 'balance-finish': c.expect(c.fixture.state.submissions).toEqual([]); break;
    case 'groups-open': await nav('/student/groups'); await c.expect(role('heading', 'Учебная группа')).toBeVisible(); break;
    case 'groups-schedule': await check('3 участников'); await check('16:00'); break;
    case 'groups-homework': await nav('/student/materials?section=history'); await click(role('button', 'Открыть домашнее задание: Математика'));
      await c.expect(detail()).toContainText('2x + 3 = 7'); break;
    case 'groups-private': await show(own()); await c.expect(own()).toContainText('2x = 4'); break;
    case 'settings-open': await nav('/student/settings'); await check('Профиль и вход'); break;
    case 'settings-edit': await click(role('button', 'Редактировать')); await c.expect(f().getByLabel('Имя', { exact: true })).toBeVisible(); break;
    case 'settings-name': await click(f().getByLabel('Класс', { exact: true }));
      await f().getByLabel('Класс', { exact: true }).press('ArrowDown');
      await f().getByLabel('Класс', { exact: true }).press('Enter');
      await c.expect(f().locator('.ant-form-item').filter({has:f().getByLabel('Класс',{exact:true})}).getByTitle('11',{exact:true})).toBeVisible();
      await c.expect(f().getByLabel('Имя', { exact: true })).toHaveValue('Демо'); break;
    case 'settings-timezone': await show(f().getByRole('combobox', { name: 'Часовой пояс', exact: true }));
      await click(f().locator('label').filter({ hasText: /^Часовой пояс$/ }));
      await c.expect(f().getByRole('combobox', { name: 'Часовой пояс', exact: true })).toBeFocused();
      await f().getByRole('combobox', { name: 'Часовой пояс', exact: true }).press('ArrowDown');
      await c.expect(f().getByRole('combobox', { name: 'Часовой пояс', exact: true })).toHaveAttribute('aria-expanded', 'true');
      await c.expect(f().locator('.ant-select-dropdown:visible').getByText('Москва, Санкт-Петербург (UTC+3)', { exact: true })).toBeVisible();
      c.evidence('profile-control-labels.json',await f().getByRole('combobox').evaluateAll(nodes=>nodes.map(el=>({id:el.id,ariaLabel:el.getAttribute('aria-label'),labelledBy:el.getAttribute('aria-labelledby'),associatedLabels:el.labels?.length||0})))); break;
    case 'settings-save': await f().getByRole('combobox', { name: 'Часовой пояс', exact: true }).press('Escape');
      await click(role('button', 'Сохранить')); await c.expect(f().getByRole('dialog')).toHaveCount(0);
      c.expect(c.fixture.state.profile.grade).toBe(11); c.expect(c.fixture.state.profile.timezone_offset).toBe(3); await check('11'); break;
    case 'settings-confirm': await show(f().locator('.student-profile-summary'));
      await c.expect(f().locator('.student-profile-summary')).toContainText('11 класс');
      await c.expect(f().locator('.student-profile-summary')).toContainText('demo.student@example.invalid');
      await c.expect(f().locator('.student-profile-summary')).toContainText('Москва, Санкт-Петербург (UTC+3)');
      c.expect(c.fixture.state.profile.grade).toBe(11); break;
    case 'notifications-open': await nav('/student/settings'); await show(text('Уведомления')); break;
    case 'notifications-toggle': await click(role('switch', 'Отключить: Задали ДЗ')); await c.expect(role('switch', 'Включить: Задали ДЗ')).toBeVisible(); break;
    case 'notifications-accounts': await click(f().getByRole('button', {name:/Способы входа$/})); await check('Google'); break;
    case 'notifications-help': await show(role('heading', 'Инструкции')); await check('Домашние задания ученика'); break;
    case 'notifications-finish': await show(text('Если репетитор ещё не подключён')); break;
    case 'recovery-open': await nav('/student/materials?section=todo'); await c.expect(f().getByRole('alert').filter({ hasText: 'Не удалось загрузить задания' })).toBeVisible(); break;
    case 'recovery-retry': c.fixture.state.failure = false; await click(role('button', 'Повторить')); await c.expect(role('button', 'Сдать решение')).toBeVisible(); break;
    case 'recovery-confirm': await check('2x + 3 = 7'); break;
    case 'recovery-access': await click(role('radio', 'Материалы')); await c.expect(role('heading', 'Линейные уравнения')).toBeVisible(); break;
    default: throw new Error('Unimplemented registry action: ' + key);
  }
}
module.exports = { action };
