/**
 * Browser half: a Session-header entry that lists every question asked in the
 * current Session and scrolls the Chat transcript to the chosen one.
 *
 * Data comes from the client's standard Session seats only:
 * - `useChat` carries the loaded Chat window, whose `user` and `steering` Nodes
 *   hold the full message text and the anchor key of the rendered row;
 * - `useProjection('turnOutline')` carries the whole-session turn outline, so
 *   turns outside the loaded window stay listed and can be paged in on demand.
 *
 * A jump pages the Turn through `session.loadThrough(seq)` when its row is not
 * mounted yet, waits for the row anchor to appear, then scrolls the
 * conversation scrollport to it.
 */
window.__ModuleLoader__.load({
  id: '@sanywhhit/dsh-session-question-navigator',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useId, useMemo, useRef, useState } = React

    /** Locale namespace owned by this plugin. */
    const NS = 'session-question-navigator'
    /** Id of the single injected stylesheet. */
    const STYLE_ID = 'dsh-session-question-navigator-css'
    /** Cap on one row's visible text. */
    const MAX_TEXT = 400
    /** Cap on one row's tooltip text, so a pasted document stays manageable. */
    const MAX_TITLE = 2000
    /** How long a jump waits for a paged Turn's row to mount. */
    const ROW_WAIT_MS = 5000
    /** How long a success announcement stays in the live region. */
    const ANNOUNCE_MS = 4000

    const en = {
      'trigger.aria': 'Question navigator, {count} questions in this session',
      'trigger.title': '{count} questions in this session',
      'panel.aria': 'Questions asked in this session',
      'panel.title': 'Questions',
      'panel.count': '{count} total',
      'panel.countFiltered': '{matched} of {count}',
      'panel.emptyFiltered': 'No question matches.',
      'panel.hint': 'Badges are turns; an indented + row is a follow-up sent into a running turn. Pick a question to jump to it.',
      'filter.search': 'Search questions…',
      'filter.clear': 'Clear search',
      'filter.reset': 'Reset filters',
      'filter.allDates': 'All dates',
      'filter.dateAria': 'Filter by date',
      'filter.prevMonth': 'Previous month',
      'filter.nextMonth': 'Next month',
      'filter.noQuestions': 'No questions on this day',
      'sort.ascTitle': 'Ascending: oldest first',
      'sort.descTitle': 'Descending: newest first',
      'date.today': 'Today',
      'date.yesterday': 'Yesterday',
      'date.unknown': 'Earlier turns',
      'panel.locating': 'Locating…',
      'panel.notChat': 'Switch the conversation back to Chat, then pick the question again.',
      'panel.notFound': 'Could not locate that question in the conversation.',
      'panel.failed': 'The jump failed. Try again.',
      'panel.located': 'Jumped to turn {turn}.',
      'item.media': '[image or file]',
    }

    const zh = {
      'trigger.aria': '提问导航，本会话 {count} 个提问',
      'trigger.title': '本会话 {count} 个提问',
      'panel.aria': '本会话的提问列表',
      'panel.title': '提问导航',
      'panel.count': '共 {count} 个',
      'panel.countFiltered': '{matched} / 共 {count} 个',
      'panel.emptyFiltered': '没有匹配的提问。',
      'panel.hint': '数字为轮次；缩进的 + 为补充提问；点击即可跳转。',
      'filter.search': '搜索提问…',
      'filter.clear': '清除搜索',
      'filter.reset': '清除筛选',
      'filter.allDates': '全部日期',
      'filter.dateAria': '按日期过滤',
      'filter.prevMonth': '上个月',
      'filter.nextMonth': '下个月',
      'filter.noQuestions': '这天没有提问',
      'sort.ascTitle': '正序：最早的在前',
      'sort.descTitle': '倒序：最新的在前',
      'date.today': '今天',
      'date.yesterday': '昨天',
      'date.unknown': '更早的轮次',
      'panel.locating': '正在定位…',
      'panel.notChat': '请先切回「对话」视图，再点一次该问题。',
      'panel.notFound': '在对话中没有找到该问题的位置。',
      'panel.failed': '跳转失败，请重试。',
      'panel.located': '已定位到第 {turn} 轮。',
      'item.media': '[图片或文件]',
    }

    const ja = {
      'trigger.aria': '質問ナビゲーター、このセッションの質問 {count} 件',
      'trigger.title': 'このセッションの質問 {count} 件',
      'panel.aria': 'このセッションで行った質問',
      'panel.title': '質問ナビゲーター',
      'panel.count': '全 {count} 件',
      'panel.countFiltered': '{matched} / 全 {count} 件',
      'panel.emptyFiltered': '一致する質問はありません。',
      'panel.hint': '数字はターン番号、字下げされた + は実行中のターンへの追加質問です。質問を選ぶとその位置へ移動します。',
      'filter.search': '質問を検索…',
      'filter.clear': '検索をクリア',
      'filter.reset': 'フィルターを解除',
      'filter.allDates': 'すべての日付',
      'filter.dateAria': '日付で絞り込む',
      'filter.prevMonth': '前の月',
      'filter.nextMonth': '次の月',
      'filter.noQuestions': 'この日の質問はありません',
      'sort.ascTitle': '昇順：古い順',
      'sort.descTitle': '降順：新しい順',
      'date.today': '今日',
      'date.yesterday': '昨日',
      'date.unknown': 'それ以前のターン',
      'panel.locating': '位置を特定しています…',
      'panel.notChat': 'ビューを「対話」に戻してから、もう一度質問を選んでください。',
      'panel.notFound': '対話の中にその質問の位置が見つかりませんでした。',
      'panel.failed': '移動に失敗しました。もう一度お試しください。',
      'panel.located': 'ターン {turn} に移動しました。',
      'item.media': '[画像またはファイル]',
    }

    const es = {
      'trigger.aria': 'Navegador de preguntas, {count} preguntas en esta sesión',
      'trigger.title': '{count} preguntas en esta sesión',
      'panel.aria': 'Preguntas de esta sesión',
      'panel.title': 'Preguntas',
      'panel.count': '{count} en total',
      'panel.countFiltered': '{matched} de {count}',
      'panel.emptyFiltered': 'Ninguna pregunta coincide.',
      'panel.hint': 'Las insignias son turnos; una fila + con sangría es un mensaje añadido a un turno en curso. Elige una pregunta para ir a ella.',
      'filter.search': 'Buscar preguntas…',
      'filter.clear': 'Borrar búsqueda',
      'filter.reset': 'Restablecer filtros',
      'filter.allDates': 'Todas las fechas',
      'filter.dateAria': 'Filtrar por fecha',
      'filter.prevMonth': 'Mes anterior',
      'filter.nextMonth': 'Mes siguiente',
      'filter.noQuestions': 'No hay preguntas en este día',
      'sort.ascTitle': 'Ascendente: primero las más antiguas',
      'sort.descTitle': 'Descendente: primero las más recientes',
      'date.today': 'Hoy',
      'date.yesterday': 'Ayer',
      'date.unknown': 'Turnos anteriores',
      'panel.locating': 'Localizando…',
      'panel.notChat': 'Vuelve a la vista «Chat» y elige la pregunta otra vez.',
      'panel.notFound': 'No se encontró esa pregunta en la conversación.',
      'panel.failed': 'El salto falló. Inténtalo de nuevo.',
      'panel.located': 'Has saltado al turno {turn}.',
      'item.media': '[imagen o archivo]',
    }

    const fr = {
      'trigger.aria': 'Navigateur de questions, {count} questions dans cette session',
      'trigger.title': '{count} questions dans cette session',
      'panel.aria': 'Questions posées dans cette session',
      'panel.title': 'Questions',
      'panel.count': '{count} au total',
      'panel.countFiltered': '{matched} sur {count}',
      'panel.emptyFiltered': 'Aucune question ne correspond.',
      'panel.hint': 'Les badges sont des tours ; une ligne + en retrait est un message ajouté à un tour en cours. Choisissez une question pour y aller.',
      'filter.search': 'Rechercher des questions…',
      'filter.clear': 'Effacer la recherche',
      'filter.reset': 'Réinitialiser les filtres',
      'filter.allDates': 'Toutes les dates',
      'filter.dateAria': 'Filtrer par date',
      'filter.prevMonth': 'Mois précédent',
      'filter.nextMonth': 'Mois suivant',
      'filter.noQuestions': 'Aucune question ce jour-là',
      'sort.ascTitle': 'Croissant : les plus anciennes d’abord',
      'sort.descTitle': 'Décroissant : les plus récentes d’abord',
      'date.today': "Aujourd'hui",
      'date.yesterday': 'Hier',
      'date.unknown': 'Tours antérieurs',
      'panel.locating': 'Localisation…',
      'panel.notChat': 'Revenez à la vue « Chat » puis choisissez à nouveau la question.',
      'panel.notFound': 'Impossible de localiser cette question dans la conversation.',
      'panel.failed': 'Le saut a échoué. Réessayez.',
      'panel.located': 'Vous êtes au tour {turn}.',
      'item.media': '[image ou fichier]',
    }

    const de = {
      'trigger.aria': 'Fragen-Navigator, {count} Fragen in dieser Sitzung',
      'trigger.title': '{count} Fragen in dieser Sitzung',
      'panel.aria': 'Fragen in dieser Sitzung',
      'panel.title': 'Fragen',
      'panel.count': '{count} insgesamt',
      'panel.countFiltered': '{matched} von {count}',
      'panel.emptyFiltered': 'Keine passende Frage.',
      'panel.hint': 'Die Badges sind Turns; eine eingerückte +-Zeile ist ein Nachtrag zu einem laufenden Turn. Klicke eine Frage an, um dorthin zu springen.',
      'filter.search': 'Fragen durchsuchen…',
      'filter.clear': 'Suche löschen',
      'filter.reset': 'Filter zurücksetzen',
      'filter.allDates': 'Alle Daten',
      'filter.dateAria': 'Nach Datum filtern',
      'filter.prevMonth': 'Vorheriger Monat',
      'filter.nextMonth': 'Nächster Monat',
      'filter.noQuestions': 'An diesem Tag keine Fragen',
      'sort.ascTitle': 'Aufsteigend: älteste zuerst',
      'sort.descTitle': 'Absteigend: neueste zuerst',
      'date.today': 'Heute',
      'date.yesterday': 'Gestern',
      'date.unknown': 'Frühere Turns',
      'panel.locating': 'Wird gesucht…',
      'panel.notChat': 'Wechsle zurück zur Ansicht „Chat“ und wähle die Frage erneut.',
      'panel.notFound': 'Die Frage wurde im Gespräch nicht gefunden.',
      'panel.failed': 'Der Sprung ist fehlgeschlagen. Versuche es erneut.',
      'panel.located': 'Zu Turn {turn} gesprungen.',
      'item.media': '[Bild oder Datei]',
    }

    const ru = {
      'trigger.aria': 'Навигатор вопросов, {count} вопросов в этой сессии',
      'trigger.title': '{count} вопросов в этой сессии',
      'panel.aria': 'Вопросы этой сессии',
      'panel.title': 'Вопросы',
      'panel.count': 'Всего {count}',
      'panel.countFiltered': '{matched} из {count}',
      'panel.emptyFiltered': 'Ни один вопрос не найден.',
      'panel.hint': 'Числа — номера циклов, строка + с отступом — сообщение, добавленное в текущий цикл. Щёлкните вопрос, чтобы перейти к нему.',
      'filter.search': 'Поиск вопросов…',
      'filter.clear': 'Очистить поиск',
      'filter.reset': 'Сбросить фильтры',
      'filter.allDates': 'Все даты',
      'filter.dateAria': 'Фильтр по дате',
      'filter.prevMonth': 'Предыдущий месяц',
      'filter.nextMonth': 'Следующий месяц',
      'filter.noQuestions': 'В этот день вопросов нет',
      'sort.ascTitle': 'По возрастанию: сначала старые',
      'sort.descTitle': 'По убыванию: сначала новые',
      'date.today': 'Сегодня',
      'date.yesterday': 'Вчера',
      'date.unknown': 'Ранние циклы',
      'panel.locating': 'Поиск расположения…',
      'panel.notChat': 'Вернитесь в представление «Чат» и снова выберите вопрос.',
      'panel.notFound': 'Не удалось найти этот вопрос в разговоре.',
      'panel.failed': 'Переход не удался. Повторите попытку.',
      'panel.located': 'Переход к циклу {turn}.',
      'item.media': '[изображение или файл]',
    }

    const pt = {
      'trigger.aria': 'Navegador de perguntas, {count} perguntas nesta sessão',
      'trigger.title': '{count} perguntas nesta sessão',
      'panel.aria': 'Perguntas desta sessão',
      'panel.title': 'Perguntas',
      'panel.count': '{count} no total',
      'panel.countFiltered': '{matched} de {count}',
      'panel.emptyFiltered': 'Nenhuma pergunta corresponde.',
      'panel.hint': 'Os emblemas são turnos; uma linha + recuada é uma mensagem enviada para um turno em execução. Clique numa pergunta para ir até ela.',
      'filter.search': 'Pesquisar perguntas…',
      'filter.clear': 'Limpar pesquisa',
      'filter.reset': 'Limpar filtros',
      'filter.allDates': 'Todas as datas',
      'filter.dateAria': 'Filtrar por data',
      'filter.prevMonth': 'Mês anterior',
      'filter.nextMonth': 'Próximo mês',
      'filter.noQuestions': 'Nenhuma pergunta neste dia',
      'sort.ascTitle': 'Crescente: mais antigas primeiro',
      'sort.descTitle': 'Decrescente: mais recentes primeiro',
      'date.today': 'Hoje',
      'date.yesterday': 'Ontem',
      'date.unknown': 'Turnos anteriores',
      'panel.locating': 'A localizar…',
      'panel.notChat': 'Volte para a vista «Chat» e escolha a pergunta novamente.',
      'panel.notFound': 'Não foi possível localizar essa pergunta na conversa.',
      'panel.failed': 'A pesquisa falhou. Tente novamente.',
      'panel.located': 'Foi para o turno {turn}.',
      'item.media': '[imagem ou ficheiro]',
    }

    const CSS_TEXT = `
.dsh-sqn-root {
  display: inline-flex;
  align-items: center;
}
.dsh-sqn-trigger {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  min-width: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  cursor: pointer;
}
.dsh-sqn-trigger[aria-expanded='true'] {
  color: var(--dsw-alias-label-primary, #1f2329);
  background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
}
.dsh-sqn-trigger:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: -2px;
}
@media (hover: hover) {
  .dsh-sqn-trigger:hover {
    color: var(--dsw-alias-label-primary, #1f2329);
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
  }
}
.dsh-sqn-trigger svg {
  flex: none;
}
.dsh-sqn-count-badge {
  flex: none;
  font-variant-numeric: tabular-nums;
}
.dsh-sqn-panel {
  position: fixed;
  z-index: 1200;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.1));
  border-radius: 16px;
  background: var(--dsw-alias-bg-overlay, #ffffff);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18);
  color: var(--dsw-alias-label-primary, #1f2329);
  font-size: 13px;
  line-height: 18px;
}
.dsh-sqn-panel:focus {
  outline: none;
}
.dsh-sqn-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px 8px;
}
.dsh-sqn-title {
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
}
.dsh-sqn-count {
  flex: none;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dsh-sqn-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 2px 6px;
}
.dsh-sqn-search {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
}
.dsh-sqn-search-glyph {
  position: absolute;
  top: 50%;
  left: 8px;
  display: inline-flex;
  color: var(--dsw-alias-label-secondary, #6b7280);
  transform: translateY(-50%);
  pointer-events: none;
}
.dsh-sqn-input {
  width: 100%;
  height: 28px;
  box-sizing: border-box;
  padding: 0 26px 0 28px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.12));
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2329);
  font: inherit;
  font-size: 12px;
  line-height: 16px;
  outline: none;
}
.dsh-sqn-input::placeholder {
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dsh-sqn-input:focus {
  border-color: var(--dsw-alias-brand-primary, #247bbf);
}
.dsh-sqn-clear {
  position: absolute;
  top: 50%;
  right: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 14px;
  line-height: 1;
  transform: translateY(-50%);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-sqn-clear:hover {
    color: var(--dsw-alias-label-primary, #1f2329);
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
  }
}
.dsh-sqn-clear:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: -2px;
}
.dsh-sqn-date {
  position: relative;
  flex: none;
}
.dsh-sqn-icon-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.12));
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  cursor: pointer;
}
.dsh-sqn-icon-btn[aria-pressed='true'],
.dsh-sqn-icon-btn[aria-expanded='true'] {
  border-color: var(--dsw-alias-brand-primary, #247bbf);
  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1f2329);
}
@media (hover: hover) {
  .dsh-sqn-icon-btn:hover {
    color: var(--dsw-alias-label-primary, #1f2329);
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
  }
}
.dsh-sqn-icon-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: -2px;
}
.dsh-sqn-cal {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 2;
  box-sizing: border-box;
  width: 236px;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.1));
  border-radius: 12px;
  background: var(--dsw-alias-bg-overlay, #ffffff);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.16);
}
.dsh-sqn-cal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 0 2px 6px;
}
.dsh-sqn-cal-title {
  flex: 1;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, #1f2329);
  text-align: center;
}
.dsh-sqn-cal-nav {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-sqn-cal-nav:hover {
    color: var(--dsw-alias-label-primary, #1f2329);
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
  }
}
.dsh-sqn-cal-nav:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: -2px;
}
.dsh-sqn-cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}
.dsh-sqn-cal-weekday {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 20px;
  font-size: 10px;
  line-height: 12px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dsh-sqn-cal-day {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #1f2329);
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-sqn-cal-day:not(:disabled):hover {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
  }
}
.dsh-sqn-cal-day:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: -2px;
}
.dsh-sqn-cal-day:disabled {
  color: var(--dsw-alias-label-secondary, #6b7280);
  opacity: 0.45;
  cursor: default;
}
.dsh-sqn-cal-day--today {
  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.18));
}
.dsh-sqn-cal-day--selected {
  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06));
  box-shadow: inset 0 0 0 1.5px var(--dsw-alias-brand-primary, #247bbf);
  color: var(--dsw-alias-brand-primary, #247bbf);
  font-weight: 600;
}
.dsh-sqn-cal-dot {
  position: absolute;
  bottom: 3px;
  left: 50%;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: currentColor;
  transform: translateX(-50%);
}
.dsh-sqn-cal-all {
  width: 100%;
  height: 26px;
  margin-top: 6px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #6b7280);
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-sqn-cal-all:hover {
    color: var(--dsw-alias-label-primary, #1f2329);
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
  }
}
.dsh-sqn-cal-all:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: -2px;
}
.dsh-sqn-group {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 10px 10px 4px;
  background: var(--dsw-alias-bg-overlay, #ffffff);
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dsh-sqn-group:first-child {
  padding-top: 2px;
}
.dsh-sqn-empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  margin: 0;
  padding: 14px 10px;
  font-size: 12px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dsh-sqn-reset {
  padding: 0;
  border: 0;
  background: none;
  color: var(--dsw-alias-brand-primary, #247bbf);
  font: inherit;
  font-size: 12px;
  line-height: 16px;
  cursor: pointer;
}
.dsh-sqn-reset:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: 2px;
}
.dsh-sqn-list {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
}
.dsh-sqn-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsh-sqn-row:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #247bbf);
  outline-offset: -2px;
}
@media (hover: hover) {
  .dsh-sqn-row:hover {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06)));
  }
}
.dsh-sqn-row[aria-disabled='true'] {
  opacity: 0.55;
  cursor: default;
}
/* A question sent into a running Turn nests under its Turn's opening question. */
.dsh-sqn-row--steering {
  padding-left: 26px;
}
.dsh-sqn-row--steering .dsh-sqn-index {
  background: transparent;
}
.dsh-sqn-index {
  flex: none;
  min-width: 22px;
  height: 18px;
  box-sizing: border-box;
  padding: 0 6px;
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-secondary, #6b7280);
  font-size: 11px;
  line-height: 18px;
  text-align: center;
}
.dsh-sqn-text {
  display: -webkit-box;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  font-size: 13px;
  line-height: 18px;
}
.dsh-sqn-hint {
  margin: 0;
  padding: 6px 10px 2px;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-secondary, #6b7280);
}
.dsh-sqn-error {
  margin: 4px 10px 2px;
  font-size: 12px;
  line-height: 16px;
  color: var(--dsw-alias-state-error-primary, #c0392b);
}
.dsh-sqn-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
`

    /** Selector hook used when the optional Chat seat is absent. */
    function noopSelectorHook(selector) {
      return selector(undefined)
    }

    /** Selector hook used when the locale seat is absent; English is the fallback. */
    function noopLocaleHook(selector) {
      return selector('en')
    }

    /** Projection hook used when the Session projection seat is absent. */
    function noopProjectionHook() {
      return undefined
    }

    /** Collapse whitespace and cap text at `limit` characters. */
    function collapse(text, limit) {
      const normalized = text.replace(/\s+/g, ' ').trim()
      if (limit === undefined || normalized.length <= limit) return normalized
      return `${normalized.slice(0, limit - 1).trimEnd()}…`
    }

    /** Read the text blocks of one message's content array. */
    function textOfContent(content) {
      if (!Array.isArray(content)) return ''
      const parts = []
      for (const block of content) {
        if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
          parts.push(block.text)
        }
      }
      return parts.join(' ')
    }

    /** Resolve a Chat Node's owning Turn number. */
    function turnOfLocation(location) {
      if (location === null || typeof location !== 'object') return undefined
      if (location.kind !== 'turn' && location.kind !== 'step') return undefined
      const turn = location.turn
      return turn !== null && typeof turn === 'object' && typeof turn.turn === 'number' ? turn.turn : undefined
    }

    /**
     * Merge the loaded Chat window with the whole-session outline.
     * @param order - loaded Chat Node keys in render order, or undefined.
     * @param nodes - loaded Chat Node reader, or undefined.
     * @param outline - `turnOutline` projection entries, or undefined.
     * @param mediaText - placeholder for a message without text.
     * @param timeByTurn - host-computed `turn/start` times, or an empty map.
     * @returns human questions in conversation order.
     */
    function buildItems(order, nodes, outline, mediaText, timeByTurn) {
      const items = []
      const coveredTurns = new Set()
      if (Array.isArray(order) && nodes !== undefined && nodes !== null && typeof nodes.get === 'function') {
        for (const key of order) {
          let node
          try {
            node = nodes.get(key)
          } catch (_error) {
            node = undefined
          }
          if (node === undefined || node === null) continue
          if (node.kind !== 'user' && node.kind !== 'steering') continue
          const turn = turnOfLocation(node.location)
          if (typeof turn === 'number') coveredTurns.add(turn)
          const raw = collapse(textOfContent(node.data === null || node.data === undefined ? undefined : node.data.content))
          const time = node.data !== null && node.data !== undefined && typeof node.data.time === 'number'
            ? node.data.time
            : (typeof turn === 'number' && timeByTurn !== undefined ? timeByTurn.get(turn) : undefined)
          items.push({
            key,
            turn,
            seq: typeof node.anchorSeq === 'number' ? node.anchorSeq : undefined,
            kind: node.kind,
            time,
            dateKey: typeof time === 'number' ? dateKeyOf(time) : '',
            text: raw === '' ? mediaText : collapse(raw, MAX_TEXT),
            full: raw === '' ? mediaText : collapse(raw, MAX_TITLE),
          })
        }
      }
      if (Array.isArray(outline)) {
        for (const entry of outline) {
          if (entry === null || typeof entry !== 'object') continue
          if (typeof entry.turn !== 'number' || coveredTurns.has(entry.turn)) continue
          const raw = typeof entry.prompt === 'string' ? collapse(entry.prompt) : ''
          // Turns outside the loaded window get their date from the host
          // `questionTurnTimes` projection, so they still group by day.
          const time = timeByTurn !== undefined ? timeByTurn.get(entry.turn) : undefined
          items.push({
            key: null,
            turn: entry.turn,
            seq: typeof entry.seq === 'number' ? entry.seq : undefined,
            kind: 'user',
            time,
            dateKey: typeof time === 'number' ? dateKeyOf(time) : '',
            text: raw === '' ? mediaText : collapse(raw, MAX_TEXT),
            full: raw === '' ? mediaText : collapse(raw, MAX_TITLE),
          })
        }
      }
      items.sort((left, right) => {
        const seqLeft = typeof left.seq === 'number' ? left.seq : Number.POSITIVE_INFINITY
        const seqRight = typeof right.seq === 'number' ? right.seq : Number.POSITIVE_INFINITY
        if (seqLeft !== seqRight) return seqLeft - seqRight
        return (left.turn === undefined ? 0 : left.turn) - (right.turn === undefined ? 0 : right.turn)
      })
      return items
    }

    /** Local calendar day key (`YYYY-MM-DD`) of one epoch millisecond. */
    function dateKeyOf(time) {
      const date = new Date(time)
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${date.getFullYear()}-${month}-${day}`
    }

    /** Translate one DSH locale id into the tag used for date formatting. */
    const LOCALE_TAGS = {
      zh: 'zh-CN',
      en: 'en',
      ja: 'ja',
      es: 'es',
      fr: 'fr',
      de: 'de',
      ru: 'ru',
      pt: 'pt',
    }

    function localeTagOf(activeLocale) {
      // Text falls back to English for a locale this bundle has no dictionary for,
      // so date formatting follows exactly the registered languages.
      return Object.hasOwn(LOCALE_TAGS, activeLocale) ? LOCALE_TAGS[activeLocale] : 'en'
    }

    /** Display label of one calendar day key. */
    function dayLabel(key, todayKey, yesterdayKey, t, localeTag) {
      if (key === '') return t('date.unknown')
      if (key === todayKey) return t('date.today')
      if (key === yesterdayKey) return t('date.yesterday')
      const [year, month, day] = key.split('-').map(Number)
      const date = new Date(year, month - 1, day)
      const options = year === new Date().getFullYear()
        ? { month: 'long', day: 'numeric' }
        : { year: 'numeric', month: 'long', day: 'numeric' }
      try {
        return new Intl.DateTimeFormat(localeTag, options).format(date)
      } catch (_error) {
        return key
      }
    }

    /** Today's and yesterday's local calendar keys. */
    function dayKeys() {
      const now = Date.now()
      return { today: dateKeyOf(now), yesterday: dateKeyOf(now - 86400000) }
    }

    /** Shift one `YYYY-MM` month key by whole months. */
    function shiftMonthKey(monthKey, delta) {
      const [year, month] = monthKey.split('-').map(Number)
      const date = new Date(year, month - 1 + delta, 1)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    }

    /** Display label of one `YYYY-MM` month key. */
    function monthLabelOf(monthKey, localeTag) {
      const [year, month] = monthKey.split('-').map(Number)
      try {
        return new Intl.DateTimeFormat(localeTag, { year: 'numeric', month: 'long' })
          .format(new Date(year, month - 1, 1))
      } catch (_error) {
        return monthKey
      }
    }

    /** The locale's first weekday in `Date#getDay` terms (0 = Sunday). */
    function firstDayOfWeek(localeTag) {
      try {
        const locale = new Intl.Locale(localeTag)
        const info = locale.weekInfo ?? (typeof locale.getWeekInfo === 'function' ? locale.getWeekInfo() : undefined)
        if (info !== undefined && typeof info.firstDay === 'number') {
          return info.firstDay === 7 ? 0 : info.firstDay
        }
      } catch (_error) {
        // Fall through to the language's own convention.
      }
      return (localeTag === 'en' || localeTag === 'ja') ? 0 : 1
    }

    /** Weekday labels in calendar order; the short form keeps them distinct per language. */
    function weekdayLabels(firstDay, localeTag) {
      const formatter = new Intl.DateTimeFormat(localeTag, { weekday: 'short' })
      const labels = []
      for (let index = 0; index < 7; index += 1) {
        labels.push(formatter.format(new Date(2024, 0, 7 + ((firstDay + index) % 7))))
      }
      return labels
    }

    /** Day numbers of one month, with leading blanks for calendar alignment. */
    function calendarCells(monthKey, firstDay) {
      const [year, month] = monthKey.split('-').map(Number)
      const first = new Date(year, month - 1, 1)
      const offset = (first.getDay() - firstDay + 7) % 7
      const days = new Date(year, month, 0).getDate()
      const cells = []
      for (let index = 0; index < offset; index += 1) cells.push(null)
      for (let day = 1; day <= days; day += 1) cells.push(day)
      return cells
    }

    /** Filter one question list by keyword and by the selected day. */
    function filterItems(items, query, dateFilter) {
      const needle = query.trim().toLowerCase()
      const numeric = /^\d+$/.test(needle)
      return items.filter((item) => {
        if (dateFilter !== '' && item.dateKey !== dateFilter) return false
        if (needle === '') return true
        if (item.full.toLowerCase().includes(needle)) return true
        return numeric && typeof item.turn === 'number' && String(item.turn) === needle
      })
    }

    /** Order questions by direction; one Turn's own messages stay chronological. */
    function sortItems(items, sortOrder) {
      const direction = sortOrder === 'asc' ? 1 : -1
      return [...items].sort((left, right) => {
        const leftTurn = typeof left.turn === 'number' ? left.turn : 0
        const rightTurn = typeof right.turn === 'number' ? right.turn : 0
        if (leftTurn !== rightTurn) return (leftTurn - rightTurn) * direction
        const leftSeq = typeof left.seq === 'number' ? left.seq : 0
        const rightSeq = typeof right.seq === 'number' ? right.seq : 0
        return leftSeq - rightSeq
      })
    }

    /** Group filtered questions by day, in the requested direction. */
    function groupByDate(items, t, sortOrder, localeTag) {
      const { today, yesterday } = dayKeys()
      const direction = sortOrder === 'asc' ? 1 : -1
      const groups = []
      const byKey = new Map()
      for (const item of items) {
        let group = byKey.get(item.dateKey)
        if (group === undefined) {
          group = { key: item.dateKey, label: dayLabel(item.dateKey, today, yesterday, t, localeTag), items: [] }
          byKey.set(item.dateKey, group)
          groups.push(group)
        }
        group.items.push(item)
      }
      groups.sort((left, right) => {
        if (left.key === right.key) return 0
        // Turns outside the loaded window carry no time; they precede it.
        if (left.key === '') return -direction
        if (right.key === '') return direction
        return (left.key < right.key ? -1 : 1) * direction
      })
      return groups
    }

    /** Escape one value for a quoted CSS attribute selector. */
    function escapeAttribute(value) {
      const text = String(value)
      if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(text)
      return text.replace(/["\\]/g, '\\$&')
    }

    /** Locate one question's rendered row inside the searched root. */
    function findRow(root, item) {
      if (typeof item.key === 'string' && item.key !== '') {
        const byKey = root.querySelector(`[data-chat-node-key="${escapeAttribute(item.key)}"]`)
        if (byKey !== null) return byKey
      }
      if (typeof item.turn === 'number') return root.querySelector(`[data-chat-turn="${item.turn}"]`)
      return null
    }

    /**
     * Find the DOM subtree that owns this Session's Chat scrollport.
     * The walker never falls back to the whole document: a global lookup could
     * land in another conversation rendered elsewhere in the frame.
     */
    function findScope(trigger) {
      let node = trigger === null || trigger === undefined ? null : trigger.parentElement
      for (let depth = 0; depth < 20 && node !== null; depth += 1) {
        if (node.querySelector('[data-conversation-scroll]') !== null) return node
        node = node.parentElement
      }
      return null
    }

    /** Scroll the conversation to one mounted row. */
    function scrollRow(row) {
      const reduceMotion = typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const behavior = reduceMotion ? 'auto' : 'smooth'
      const scroller = row.closest('[data-conversation-scroll]')
      if (scroller === null) {
        row.scrollIntoView({ block: 'center', behavior })
        return
      }
      const offset = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      const top = Math.max(0, scroller.scrollTop + offset - 16)
      scroller.scrollTo({ top, behavior })
    }

    /** Poll for a row until it mounts or the wait expires. */
    function waitForRow(find, timeoutMs) {
      const deadline = Date.now() + timeoutMs
      return new Promise((resolve) => {
        const step = () => {
          const row = find()
          if (row !== null) {
            resolve(row)
            return
          }
          if (Date.now() >= deadline) {
            resolve(null)
            return
          }
          window.setTimeout(step, 100)
        }
        step()
      })
    }

    /**
     * Page a turn in when needed, then scroll to its row.
     * @param ctx - client root context.
     * @param sessionId - Session that owns the header entry.
     * @param item - chosen question.
     * @param trigger - the header entry element, used to scope the DOM lookup.
     * @returns `ok`, `no-chat` when the Chat transcript is not rendered, or
     *          `not-found` when the row never appeared.
     */
    async function revealQuestion(ctx, sessionId, item, trigger) {
      const scope = findScope(trigger)
      if (scope === null || scope.querySelector('[data-chat-flow]') === null) return 'no-chat'
      const find = () => findRow(scope, item)
      let row = find()
      if (row === null && typeof item.seq === 'number') {
        const binding = ctx.sessions.binding(sessionId)
        const session = binding === undefined || binding === null ? undefined : binding.session
        if (session !== undefined && session !== null && typeof session.loadThrough === 'function') {
          try {
            await session.loadThrough(item.seq)
          } catch (_error) {
            // A refused page request leaves the row absent; the caller reports it.
          }
          row = await waitForRow(find, ROW_WAIT_MS)
        }
      }
      if (row === null) {
        return scope.querySelector('[data-chat-flow]') === null ? 'no-chat' : 'not-found'
      }
      scrollRow(row)
      return 'ok'
    }

    /** One question row's badge text. */
    function badgeText(item, index) {
      if (item.kind === 'steering') return '+'
      return typeof item.turn === 'number' ? String(item.turn) : String(index + 1)
    }

    /** The Session-header entry and its question panel. */
    function QuestionNavigator(props) {
      const { useSession, useChat, useProjection, useLocale, reveal, t } = props
      const openState = useSession(snapshot => snapshot.openState)
      const readChat = typeof useChat === 'function' ? useChat : noopSelectorHook
      const readProjection = typeof useProjection === 'function' ? useProjection : noopProjectionHook
      const readLocale = typeof useLocale === 'function' ? useLocale : noopLocaleHook
      // Dates and weekday names follow the DSH language, not the OS locale.
      const activeLocale = readLocale(value => value)
      const localeTag = localeTagOf(activeLocale)
      const order = readChat(snapshot => (snapshot === undefined ? undefined : snapshot.order))
      const nodes = readChat(snapshot => (snapshot === undefined ? undefined : snapshot.nodes))
      const outlineValue = readProjection('turnOutline')
      // The wire value is the entry array; a raw fold state carries it under
      // `turns`, so accept either without importing the projection types.
      const outline = Array.isArray(outlineValue)
        ? outlineValue
        : (outlineValue !== null && typeof outlineValue === 'object' && Array.isArray(outlineValue.turns)
          ? outlineValue.turns
          : undefined)
      const mediaText = t('item.media')
      const turnTimesValue = readProjection('questionTurnTimes')
      const turnTimes = Array.isArray(turnTimesValue)
        ? turnTimesValue
        : (turnTimesValue !== null && typeof turnTimesValue === 'object' && Array.isArray(turnTimesValue.turns)
          ? turnTimesValue.turns
          : undefined)
      const timeByTurn = useMemo(() => {
        const map = new Map()
        if (Array.isArray(turnTimes)) {
          for (const entry of turnTimes) {
            if (entry !== null && typeof entry === 'object'
              && Number.isSafeInteger(entry.turn) && typeof entry.time === 'number') {
              map.set(entry.turn, entry.time)
            }
          }
        }
        return map
      }, [turnTimes])
      const items = useMemo(
        () => buildItems(order, nodes, outline, mediaText, timeByTurn),
        [order, nodes, outline, mediaText, timeByTurn],
      )
      // Questions per local day in the loaded window, for the calendar and its dots.
      const dateIndex = useMemo(() => {
        const counts = new Map()
        for (const item of items) {
          if (item.dateKey === '') continue
          counts.set(item.dateKey, (counts.get(item.dateKey) ?? 0) + 1)
        }
        return counts
      }, [items])
      const dateOptions = useMemo(() => {
        const { today, yesterday } = dayKeys()
        return [...dateIndex.keys()]
          .sort((left, right) => (left < right ? 1 : -1))
          .map(key => ({ key, label: dayLabel(key, today, yesterday, t, localeTag), count: dateIndex.get(key) ?? 0 }))
      }, [dateIndex, t, localeTag])
      const [open, setOpen] = useState(false)
      const [position, setPosition] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [announcement, setAnnouncement] = useState('')
      const [query, setQuery] = useState('')
      const [dateFilter, setDateFilter] = useState('')
      const [sortOrder, setSortOrder] = useState('desc')
      const [dateMenuOpen, setDateMenuOpen] = useState(false)
      const [calendarMonth, setCalendarMonth] = useState('')
      const panelId = `dsh-sqn-panel-${useId().replace(/:/g, '')}`
      const triggerRef = useRef(null)
      const panelRef = useRef(null)
      const dateWrapRef = useRef(null)
      const busyRef = useRef(false)
      const announceTimer = useRef(null)

      const measure = useCallback(() => {
        const trigger = triggerRef.current
        if (trigger === null) return
        const rect = trigger.getBoundingClientRect()
        const width = Math.max(180, Math.min(380, window.innerWidth - 24))
        const minRight = 12
        const maxRight = Math.max(minRight, window.innerWidth - width - minRight)
        const right = Math.min(Math.max(minRight, window.innerWidth - rect.right), maxRight)
        const spaceBelow = window.innerHeight - rect.bottom - 16
        const spaceAbove = rect.top - 16
        // Prefer below the entry; flip above when the lower half cannot hold the panel.
        const above = spaceBelow < 220 && spaceAbove > spaceBelow
        const maxHeight = Math.max(160, Math.min(560, (above ? spaceAbove : spaceBelow) - 8))
        setPosition(above
          ? { bottom: window.innerHeight - rect.top + 8, right, width, maxHeight }
          : { top: rect.bottom + 8, right, width, maxHeight })
      }, [])

      useEffect(() => () => {
        if (announceTimer.current !== null) window.clearTimeout(announceTimer.current)
      }, [])

      // A Session that closes, or loses its last question, must not leave a
      // stale panel waiting to reappear at an old fixed position.
      useEffect(() => {
        if (openState === 'open' && items.length > 0) return
        setOpen(false)
        setPosition(null)
        setError(null)
        setBusy(false)
        setDateMenuOpen(false)
      }, [openState, items.length])

      // Closing the panel drops its filters, so reopening never hides questions silently.
      useEffect(() => {
        if (open) return
        setQuery('')
        setDateFilter('')
        setDateMenuOpen(false)
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        measure()
        window.addEventListener('resize', measure)
        const focusTimer = window.setTimeout(() => {
          if (panelRef.current !== null) panelRef.current.focus()
        }, 0)
        return () => {
          window.removeEventListener('resize', measure)
          window.clearTimeout(focusTimer)
        }
      }, [open, measure])

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const target = event.target
          if (!(target instanceof Node)) return
          // The date menu closes on a click anywhere outside its own anchor.
          if (dateWrapRef.current !== null && !dateWrapRef.current.contains(target)) setDateMenuOpen(false)
          if (panelRef.current !== null && panelRef.current.contains(target)) return
          if (triggerRef.current !== null && triggerRef.current.contains(target)) return
          setOpen(false)
        }
        // Document-level so Escape still closes the panel after a row loses focus.
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          if (dateMenuOpen) {
            setDateMenuOpen(false)
            return
          }
          setOpen(false)
          if (triggerRef.current !== null) triggerRef.current.focus()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        // Bubble phase, so the search field can consume its own Escape first.
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open, dateMenuOpen])

      const announce = useCallback((text) => {
        setAnnouncement(text)
        if (announceTimer.current !== null) window.clearTimeout(announceTimer.current)
        announceTimer.current = window.setTimeout(() => { setAnnouncement('') }, ANNOUNCE_MS)
      }, [])

      const choose = useCallback(async (item, index) => {
        if (busyRef.current) return
        busyRef.current = true
        setError(null)
        setBusy(true)
        let outcome = 'failed'
        try {
          outcome = await reveal(item, triggerRef.current)
        } catch (_error) {
          outcome = 'failed'
        }
        busyRef.current = false
        setBusy(false)
        if (outcome === 'ok') {
          setOpen(false)
          announce(t('panel.located', {
            turn: typeof item.turn === 'number' ? item.turn : index + 1,
          }))
          if (triggerRef.current !== null) triggerRef.current.focus()
          return
        }
        setError(t(outcome === 'no-chat' ? 'panel.notChat' : (outcome === 'not-found' ? 'panel.notFound' : 'panel.failed')))
      }, [announce, reveal, t])

      if (openState !== 'open' || items.length === 0) return null
      const count = items.length
      const toggle = () => {
        if (open) {
          setOpen(false)
          return
        }
        setError(null)
        measure()
        setOpen(true)
      }
      const matches = filterItems(items, query, dateFilter)
      const groups = groupByDate(sortItems(matches, sortOrder), t, sortOrder, localeTag)
      const countText = matches.length === count
        ? t('panel.count', { count })
        : t('panel.countFiltered', { matched: matches.length, count })
      const onSearchKeyDown = (event) => {
        if (event.key !== 'Escape' || query === '') return
        event.preventDefault()
        event.stopPropagation()
        setQuery('')
      }
      const resetFilters = () => {
        setQuery('')
        setDateFilter('')
        setDateMenuOpen(false)
      }
      const searchGlyph = h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('circle', { cx: 5, cy: 5, r: 3.4, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }),
        h('path', { d: 'M 7.6 7.6 L 10.3 10.3', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round' }))
      const calendarGlyph = h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { x: 1.7, y: 2.7, width: 10.6, height: 9.6, rx: 2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3 }),
        h('path', { d: 'M 1.7 5.7 H 12.3', stroke: 'currentColor', 'stroke-width': 1.3 }),
        h('path', { d: 'M 4.6 1.3 V 3.7 M 9.4 1.3 V 3.7', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round' }))
      const sortGlyph = sortOrder === 'asc'
        ? h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', focusable: 'false' },
          h('path', { d: 'M 7 12 V 2.4', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round' }),
          h('path', { d: 'M 3.6 5.8 L 7 2.4 L 10.4 5.8', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
        : h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', focusable: 'false' },
          h('path', { d: 'M 7 2 V 11.6', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round' }),
          h('path', { d: 'M 3.6 8.2 L 7 11.6 L 10.4 8.2', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
      const chevronLeft = h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M 7.4 2.4 L 3.8 6 L 7.4 9.6', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
      const chevronRight = h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M 4.6 2.4 L 8.2 6 L 4.6 9.6', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
      const { today: todayKey, yesterday: yesterdayKey } = dayKeys()
      const calendarFirstDay = firstDayOfWeek(localeTag)
      const calendarWeekdays = weekdayLabels(calendarFirstDay, localeTag)
      const calendarDayCells = calendarMonth === '' ? [] : calendarCells(calendarMonth, calendarFirstDay)
      const renderDay = (day) => {
        const key = `${calendarMonth}-${String(day).padStart(2, '0')}`
        const count = dateIndex.get(key) ?? 0
        const selected = dateFilter === key
        const classes = ['dsh-sqn-cal-day']
        if (key === todayKey) classes.push('dsh-sqn-cal-day--today')
        if (selected) classes.push('dsh-sqn-cal-day--selected')
        return h('button', {
          key,
          type: 'button',
          className: classes.join(' '),
          disabled: count === 0,
          'aria-pressed': selected ? 'true' : 'false',
          title: count === 0
            ? t('filter.noQuestions')
            : `${dayLabel(key, todayKey, yesterdayKey, t)} · ${t('panel.count', { count })}`,
          onClick: () => { setDateFilter(key); setDateMenuOpen(false) },
        },
        String(day),
        count === 0 ? null : h('span', { className: 'dsh-sqn-cal-dot', 'aria-hidden': 'true' }))
      }
      const activeDateLabel = dateOptions.find(option => option.key === dateFilter)?.label
      const dateButtonLabel = activeDateLabel === undefined
        ? t('filter.dateAria')
        : `${t('filter.dateAria')} · ${activeDateLabel}`
      const sortLabel = sortOrder === 'asc' ? t('sort.ascTitle') : t('sort.descTitle')
      const renderRow = (item, index) => h('li', {
        key: item.key === null || item.key === undefined ? `turn-${item.turn}-${index}` : item.key,
      }, h('button', {
        type: 'button',
        className: item.kind === 'steering' ? 'dsh-sqn-row dsh-sqn-row--steering' : 'dsh-sqn-row',
        title: item.full,
        'aria-disabled': busy ? 'true' : undefined,
        onClick: () => { void choose(item, index) },
      },
      h('span', { className: 'dsh-sqn-index' }, badgeText(item, index)),
      h('span', { className: 'dsh-sqn-text' }, item.text)))
      const listRows = []
      let rowIndex = 0
      for (const group of groups) {
        listRows.push(h('li', { key: `group:${group.key}`, className: 'dsh-sqn-group' }, group.label))
        for (const item of group.items) {
          listRows.push(renderRow(item, rowIndex))
          rowIndex += 1
        }
      }

      const panel = open && position !== null
        ? ReactDOM.createPortal(h('div', {
          ref: panelRef,
          id: panelId,
          className: 'dsh-sqn-panel',
          style: position,
          role: 'dialog',
          'aria-label': t('panel.aria'),
          tabIndex: -1,
          'data-sqn-panel': '',
        },
        h('div', { className: 'dsh-sqn-head' },
          h('span', { className: 'dsh-sqn-title' }, t('panel.title')),
          h('span', { className: 'dsh-sqn-count' }, countText)),
        h('div', { className: 'dsh-sqn-filters' },
          h('div', { className: 'dsh-sqn-search' },
            h('span', { className: 'dsh-sqn-search-glyph', 'aria-hidden': 'true' }, searchGlyph),
            h('input', {
              className: 'dsh-sqn-input',
              type: 'text',
              value: query,
              placeholder: t('filter.search'),
              'aria-label': t('filter.search'),
              onChange: (event) => { setQuery(event.target.value) },
              onKeyDown: onSearchKeyDown,
            }),
            query === '' ? null : h('button', {
              type: 'button',
              className: 'dsh-sqn-clear',
              'aria-label': t('filter.clear'),
              title: t('filter.clear'),
              onClick: () => { setQuery('') },
            }, '×')),
          h('div', { className: 'dsh-sqn-date', ref: dateWrapRef },
            h('button', {
              type: 'button',
              className: 'dsh-sqn-icon-btn',
              'aria-pressed': dateFilter === '' ? 'false' : 'true',
              'aria-expanded': dateMenuOpen,
              'aria-haspopup': 'menu',
              'aria-label': dateButtonLabel,
              title: dateButtonLabel,
              onClick: () => {
                if (dateMenuOpen) {
                  setDateMenuOpen(false)
                  return
                }
                const base = dateFilter !== '' ? dateFilter : (dateOptions[0]?.key ?? dateKeyOf(Date.now()))
                setCalendarMonth(base.slice(0, 7))
                setDateMenuOpen(true)
              },
            }, calendarGlyph),
            dateMenuOpen ? h('div', {
              className: 'dsh-sqn-cal',
              role: 'dialog',
              'aria-label': t('filter.dateAria'),
            },
            h('div', { className: 'dsh-sqn-cal-head' },
              h('button', {
                type: 'button',
                className: 'dsh-sqn-cal-nav',
                'aria-label': t('filter.prevMonth'),
                title: t('filter.prevMonth'),
                onClick: () => { setCalendarMonth(current => shiftMonthKey(current, -1)) },
              }, chevronLeft),
              h('span', { className: 'dsh-sqn-cal-title', 'aria-live': 'polite' }, monthLabelOf(calendarMonth, localeTag)),
              h('button', {
                type: 'button',
                className: 'dsh-sqn-cal-nav',
                'aria-label': t('filter.nextMonth'),
                title: t('filter.nextMonth'),
                onClick: () => { setCalendarMonth(current => shiftMonthKey(current, 1)) },
              }, chevronRight)),
            h('div', { className: 'dsh-sqn-cal-grid' },
              calendarWeekdays.map((label, index) => h('span', {
                key: `weekday-${index}`,
                className: 'dsh-sqn-cal-weekday',
                'aria-hidden': 'true',
              }, label)),
              calendarDayCells.map((day, index) => (day === null
                ? h('span', { key: `blank-${index}`, className: 'dsh-sqn-cal-blank', 'aria-hidden': 'true' })
                : renderDay(day)))),
            h('button', {
              type: 'button',
              className: 'dsh-sqn-cal-all',
              onClick: () => { setDateFilter(''); setDateMenuOpen(false) },
            }, t('filter.allDates'))) : null),
          h('button', {
            type: 'button',
            className: 'dsh-sqn-icon-btn',
            'aria-label': sortLabel,
            title: sortLabel,
            onClick: () => { setSortOrder(current => (current === 'asc' ? 'desc' : 'asc')) },
          }, sortGlyph)),
        matches.length === 0
          ? h('div', { className: 'dsh-sqn-empty' },
            h('span', null, t('panel.emptyFiltered')),
            h('button', { type: 'button', className: 'dsh-sqn-reset', onClick: resetFilters }, t('filter.reset')))
          : h('ul', { className: 'dsh-sqn-list', 'aria-busy': busy ? 'true' : undefined }, listRows),
        busy ? h('p', { className: 'dsh-sqn-hint', role: 'status' }, t('panel.locating')) : null,
        error !== null ? h('p', { className: 'dsh-sqn-error', role: 'alert' }, error) : null,
        h('p', { className: 'dsh-sqn-hint' }, t('panel.hint'))), document.body)
        : null

      return h('span', { className: 'dsh-sqn-root' },
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'dsh-sqn-trigger',
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-controls': open ? panelId : undefined,
          'aria-label': t('trigger.aria', { count }),
          title: t('trigger.title', { count }),
          onClick: toggle,
        },
        h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' },
          h('circle', { cx: 3.1, cy: 4, r: 1.25, fill: 'currentColor' }),
          h('rect', { x: 6, y: 3.1, width: 8, height: 1.8, rx: 0.9, fill: 'currentColor' }),
          h('circle', { cx: 3.1, cy: 8, r: 1.25, fill: 'currentColor' }),
          h('rect', { x: 6, y: 7.1, width: 8, height: 1.8, rx: 0.9, fill: 'currentColor' }),
          h('circle', { cx: 3.1, cy: 12, r: 1.25, fill: 'currentColor' }),
          h('rect', { x: 6, y: 11.1, width: 5, height: 1.8, rx: 0.9, fill: 'currentColor' })),
        h('span', { className: 'dsh-sqn-count-badge', 'aria-hidden': 'true' }, String(count))),
        panel,
        h('span', { className: 'dsh-sqn-sr', role: 'status', 'aria-live': 'polite' }, announcement))
    }

    /** Client plugin body: dictionaries, styles, and the header entry. */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'session-question-navigator: dictionaries')
      ctx.effect(() => {
        if (document.getElementById(STYLE_ID) !== null) return () => {}
        const style = document.createElement('style')
        style.id = STYLE_ID
        style.textContent = CSS_TEXT
        document.head.appendChild(style)
        return () => { style.remove() }
      }, 'session-question-navigator: styles')
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities',
        id: 'session-question-navigator',
        order: 7,
        locale: NS,
        inject: sessionId => ({
          reveal: (item, trigger) => revealQuestion(ctx, sessionId, item, trigger),
          // Re-render on a language switch so date formatting follows the DSH locale.
          hooks: {
            locale: {
              getSnapshot: () => ctx.locale.getSnapshot().active,
              subscribe: listener => ctx.locale.subscribe(listener),
            },
          },
        }),
      }, QuestionNavigator))
    }

    return {
      inject: ['slots', 'sessions', 'locale'],
      apply,
    }
  },
})