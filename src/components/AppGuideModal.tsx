import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Layers,
  CheckSquare,
  Edit2,
  StickyNote,
  Shield,
  Database,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Star,
  Clock,
  AlertTriangle,
  Printer,
  ClipboardPaste,
  PenTool,
  Link2,
  PictureInPicture2,
  Users,
  Eye,
  Trash2,
  History,
  Sparkles,
} from 'lucide-react';

interface AppGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GuideStep {
  id: string;
  stepNumber: number;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  accentColor: string;
  cards: {
    icon: React.ReactNode;
    title: string;
    description: string;
    badge?: string;
  }[];
  tip: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'navigation',
    stepNumber: 1,
    shortTitle: 'Навігація та структура',
    title: 'Крок 1. Структура додатку та швидка навігація',
    subtitle:
      'Інтерфейс побудовано у 3 колонки для швидкого пошуку та перегляду робочих інструкцій.',
    icon: <Layers className="w-5 h-5" />,
    accentColor: 'bg-sky-600',
    cards: [
      {
        icon: <Layers className="w-4 h-4 text-sky-500" />,
        title: 'Ліва панель: Групи, підгрупи та теги',
        description:
          'Обирайте потрібну папку чи підпапку або фільтруйте інструкції за кольоровими тегами внизу панелі. При переході в іншу папку попередня відкрита інструкція автоматично закривається.',
      },
      {
        icon: <Star className="w-4 h-4 text-amber-500" />,
        title: 'Обрані (Закріплені) та Нещодавно переглянуті',
        description:
          'Закріплюйте важливі папки, підпапки або інструкції зірочкою — вони зберігаються персонально для вашого профілю у вкладці «Обрані».',
        badge: 'Персонально',
      },
      {
        icon: <AlertTriangle className="w-4 h-4 text-rose-500" />,
        title: 'Глобальний пошук та контроль актуальності',
        description:
          'Пошук миттєво знаходить текст у назвах, описах, кроках і файлах. Кнопка «Потребують підтвердження» показує інструкції та файли, термін перевірки яких минув.',
      },
      {
        icon: <Sparkles className="w-4 h-4 text-purple-500" />,
        title: '3 теми оформлення у верхній панелі',
        description:
          'Перемикайте тему у правому верхньому куті вікна: «Світла», «Темна» або глибока «Чорна» (OLED).',
      },
    ],
    tip: 'Порада: Ви можете розгорнути будь-яку відкриту інструкцію на весь екран кнопкою масштабування у правому верхньому куті інструкції.',
  },
  {
    id: 'reading-pdf',
    stepNumber: 2,
    shortTitle: 'Перегляд та PDF',
    title: 'Крок 2. Поетапне виконання, вкладення та друк у PDF',
    subtitle:
      'За замовчуванням додаток працює в безпечному режимі читання, щоб уникнути випадкових змін.',
    icon: <CheckSquare className="w-5 h-5" />,
    accentColor: 'bg-emerald-600',
    cards: [
      {
        icon: <CheckSquare className="w-4 h-4 text-emerald-500" />,
        title: 'Інтерактивний чек-лист виконання етапів',
        description:
          'Під час роботи відмічайте виконані кроки галочками. Додаток автоматично рахує прогрес виконання у відсотках, який можна скинути кнопкою «Скинути».',
      },
      {
        icon: < Eye className="w-4 h-4 text-sky-500" />,
        title: 'Фотографії та прикріплені робочі файли',
        description:
          'Натисніть на будь-яке фото в етапі для перегляду у повному розмірі з масштабуванням. Прикріплені файли (PDF, Excel, Word, CorelDraw, Photoshop, TXT) відкриваються або зберігаються одним кліком.',
      },
      {
        icon: <Printer className="w-4 h-4 text-indigo-500" />,
        title: 'Експорт у PDF та поетапний друк',
        description:
          'Друкуйте або зберігайте в PDF усю інструкцію чи окремий вибраний етап. Доступні режими «Суцільний» та «Один етап на сторінку» з автоматичною нумерацією аркушів (1 з N) і підписом хто та коли надрукував.',
        badge: 'PDF / Друк',
      },
      {
        icon: <Link2 className="w-4 h-4 text-sky-500" />,
        title: 'Швидкі переходи між пов’язаними інструкціями',
        description:
          'Якщо етап містить внутрішнє посилання на іншу інструкцію, натисніть на нього для миттєвого переходу.',
      },
    ],
    tip: 'Порада: Біля заголовка кожного окремого етапу є власна іконка принтера — вона дозволяє швидко роздрукувати лише цей конкретний крок.',
  },
  {
    id: 'editing',
    stepNumber: 3,
    shortTitle: 'Редагування',
    title: 'Крок 3. Створення та редагування інструкцій',
    subtitle:
      'Зручні інструменти для швидкого наповнення інструкцій скріншотами, анотаціями та файлами.',
    icon: <Edit2 className="w-5 h-5" />,
    accentColor: 'bg-sky-600',
    cards: [
      {
        icon: <Edit2 className="w-4 h-4 text-sky-500" />,
        title: 'Вхід у режим редагування',
        description:
          'Натисніть кнопку «Редагування» у лівій панелі та введіть пароль редактора (за замовчуванням: 1). Поля опису етапів автоматично масштабуються під обсяг введеного тексту.',
        badge: 'Пароль: 1',
      },
      {
        icon: <ClipboardPaste className="w-4 h-4 text-emerald-500" />,
        title: 'Вставка скріншотів через Ctrl + V та Drag & Drop',
        description:
          'Зробіть скріншот на ПК і просто натисніть Ctrl + V — зображення миттєво додасться у вибраний етап. Порядок етапів легко змінюється перетягуванням мишкою.',
        badge: 'Ctrl + V',
      },
      {
        icon: <PenTool className="w-4 h-4 text-amber-500" />,
        title: 'Вбудований фоторедактор (анотації на фото)',
        description:
          'Натисніть іконку олівця на доданому фото, щоб намалювати стрілки, виділити важливі зони прямокутником або додати текстовий підпис поверх зображення.',
      },
      {
        icon: <History className="w-4 h-4 text-indigo-500" />,
        title: 'Шаблони, захист від конфліктів та Історія',
        description:
          'Використовуйте готові шаблони кроків, вставляйте посилання між інструкціями та переглядайте повну історію змін інструкції кнопкою «Історія».',
      },
    ],
    tip: 'Порада: Якщо ви випадково спробуєте закрити додаток або перейти в іншу папку з незбереженими змінами, система попередить вас і запропонує зберегти роботу.',
  },
  {
    id: 'personal-notes',
    stepNumber: 4,
    shortTitle: 'Особисті нотатки',
    title: 'Крок 4. Особисті нотатки та плаваюче вікно',
    subtitle:
      'Ваші приватні записи, які зберігаються виключно у вашому профілі й не потрапляють у загальну бібліотеку.',
    icon: <StickyNote className="w-5 h-5" />,
    accentColor: 'bg-emerald-600',
    cards: [
      {
        icon: <StickyNote className="w-4 h-4 text-emerald-500" />,
        title: 'Кнопка нотаток у верхній панелі',
        description:
          'Натисніть іконку нотатки у верхньому рядку вікна (перед перемикачем тем), щоб відкрити свої особисті нотатки. Для роботи з ними не потрібно вмикати режим редагування бази.',
        badge: 'Лише для вас',
      },
      {
        icon: <Link2 className="w-4 h-4 text-sky-500" />,
        title: 'Прикріплення до інструкцій та окремих етапів',
        description:
          'Ви можете прикріпити нотатку як до цілої інструкції, так і до конкретного етапу (іконка нотатки з «+» у заголовку інструкції чи етапу).',
      },
      {
        icon: <Check className="w-4 h-4 text-emerald-500" />,
        title: 'Миттєве відкриття нотатки прямо з етапу чи інструкції',
        description:
          'Коли до інструкції або етапу прикріплена нотатка, у ньому з’являється зелена кнопка з назвою нотатки — натисніть її, щоб переглянути або доповнити запис, не виходячи з інструкції.',
      },
      {
        icon: <PictureInPicture2 className="w-4 h-4 text-purple-500" />,
        title: 'Окреме плаваюче вікно («Поверх вікон»)',
        description:
          'Натисніть «Плаваюче вікно» у нотатці, щоб винести її в окреме вікно Windows. Воно працює поза межами додатку і залишається видимим навіть коли основний додаток згорнутий.',
        badge: 'Поверх вікон',
      },
    ],
    tip: 'Порада: До особистих нотаток можна призначати наявні теги або створювати власні персональні теги з кольорами для швидкої фільтрації.',
  },
  {
    id: 'users-admin',
    stepNumber: 5,
    shortTitle: 'Користувачі та Адмін',
    title: 'Крок 5. Профілі користувачів та налаштування Адміністратора',
    subtitle:
      'Персональна авторизація, підтвердження нових облікових записів та контроль ознайомлення працівників.',
    icon: <Shield className="w-5 h-5" />,
    accentColor: 'bg-amber-600',
    cards: [
      {
        icon: <Users className="w-4 h-4 text-sky-500" />,
        title: 'Підтвердження нових користувачів Адміністратором',
        description:
          'Коли новий працівник створює профіль при першому вході, він очікує підтвердження Адміністратором. Користувачі, створені самим Адміном, активуються миттєво.',
      },
      {
        icon: <Edit2 className="w-4 h-4 text-emerald-500" />,
        title: 'Зміна власного нікнейму та керування іменами',
        description:
          'Кожен користувач може змінити свій нікнейм (іконка олівця біля імені в бічній панелі або в Налаштуваннях). Адміністратор може змінювати нікнейм будь-якого профілю та самого Адміна.',
      },
      {
        icon: <Clock className="w-4 h-4 text-amber-500" />,
        title: 'Вкладка «Адмін»: Термін актуальності (1–12+ міс.)',
        description:
          'Тільки в Адміністратора у Налаштуваннях є вкладка «Адмін», де повзунком або числом задається термін актуальності інструкцій та прикріплених файлів у місяцях.',
        badge: 'Тільки Адмін',
      },
      {
        icon: <Eye className="w-4 h-4 text-indigo-500" />,
        title: 'Контроль ознайомлення працівників',
        description:
          'Адміністратор бачить у кожній інструкції кнопку «Ознайомлення» зі списком хто і коли останній раз читав інструкцію, а також хто ще не ознайомився.',
        badge: 'Тільки Адмін',
      },
    ],
    tip: 'Порада: Звичайні підтверджені користувачі входять автоматично при запуску додатку, а профіль Адміністратора завжди захищений паролем Адміна.',
  },
  {
    id: 'storage-backups',
    stepNumber: 6,
    shortTitle: 'База, Бекапи та Кошик',
    title: 'Крок 6. Спільна серверна папка, Бекапи та Кошик',
    subtitle:
      'Надійне збереження даних у локальній мережі, захист від випадкового видалення та історія дій.',
    icon: <Database className="w-5 h-5" />,
    accentColor: 'bg-indigo-600',
    cards: [
      {
        icon: <Database className="w-4 h-4 text-sky-500" />,
        title: 'Підключення спільної мережевої папки (Сервера)',
        description:
          'У вікні входу або в «Налаштування → Серверні копії» вкажіть шлях до спільної папки в мережі, щоб усі комп’ютери працювали з єдиною базою інструкцій у реальному часі.',
      },
      {
        icon: <Shield className="w-4 h-4 text-emerald-500" />,
        title: '30-денні резервні копії із захистом від втрати даних',
        description:
          'Додаток автоматично створює щоденні бекапи. Якщо в поточній базі стало менше інструкцій чи папок, ніж у попередньому бекапі, система попередить про це та покаже список видалених елементів.',
      },
      {
        icon: <Trash2 className="w-4 h-4 text-rose-500" />,
        title: 'Кошик для видалених інструкцій і папок (30 днів)',
        description:
          'Видалені інструкції, групи та підгрупи не зникають безслідно — вони переміщуються в «Кошик», звідки їх можна відновити в один клік протягом 30 днів.',
      },
      {
        icon: <BookOpen className="w-4 h-4 text-amber-500" />,
        title: 'Повторний перегляд цієї інструкції',
        description:
          'Ця покрокова інструкція автоматично відкривається лише при першому запуску. Ви завжди можете відкрити її повторно у вікні «Налаштування» кнопкою «Інструкція користувача».',
      },
    ],
    tip: 'Порада: Перед будь-яким відновленням бази з резервної копії можна натиснути «Порівняти», щоб детально побачити всі зміни в папках, підпапках, тегах, етапах і вкладеннях.',
  },
];

export const AppGuideModal: React.FC<AppGuideModalProps> = ({ isOpen, onClose }) => {
  const [currentStepIdx, setCurrentStepIdx] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setCurrentStepIdx(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setCurrentStepIdx((prev) => Math.min(GUIDE_STEPS.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentStepIdx((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const step = GUIDE_STEPS[currentStepIdx];
  const isFirst = currentStepIdx === 0;
  const isLast = currentStepIdx === GUIDE_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-fadeIn select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white dark:bg-[#131720] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#131720] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Покрокова інструкція по користуванню додатком
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300">
                  Крок {currentStepIdx + 1} з {GUIDE_STEPS.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Головний функціонал, особисті нотатки та важливі налаштування Work Instructions
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            title="Закрити інструкцію"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Navigation Pills Bar */}
        <div className="px-6 py-2.5 bg-white dark:bg-[#1a202c] border-b border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
          {GUIDE_STEPS.map((s, idx) => {
            const active = idx === currentStepIdx;
            const completed = idx < currentStepIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrentStepIdx(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 border ${
                  active
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : completed
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-[#f8fafc] dark:bg-[#131720] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${
                    active
                      ? 'bg-white/20 text-white'
                      : completed
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {completed ? <Check className="w-2.5 h-2.5" /> : s.stepNumber}
                </span>
                <span>{s.shortTitle}</span>
              </button>
            );
          })}
        </div>

        {/* Active Step Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white dark:bg-[#0f131a]">
          {/* Step Banner */}
          <div className="p-4 rounded-2xl bg-[#f8fafc] dark:bg-[#131720] border border-slate-200 dark:border-slate-800 flex items-start gap-3.5">
            <div
              className={`w-10 h-10 rounded-xl ${step.accentColor} text-white flex items-center justify-center shrink-0 shadow-xs`}
            >
              {step.icon}
            </div>
            <div className="space-y-1 min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {step.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {step.subtitle}
              </p>
            </div>
          </div>

          {/* 4 Feature Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {step.cards.map((card, i) => (
              <div
                key={i}
                className="p-4 rounded-xl bg-[#f8fafc] dark:bg-[#1a202c] border border-slate-200/90 dark:border-slate-800 space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                        {card.icon}
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {card.title}
                      </h4>
                    </div>
                    {card.badge && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 shrink-0">
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {card.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Helpful Tip Box */}
          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{step.tip}</span>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-[#f8fafc] dark:bg-[#131720] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            {GUIDE_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrentStepIdx(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === currentStepIdx
                    ? 'w-6 bg-sky-600'
                    : 'w-2 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400'
                }`}
                title={s.shortTitle}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              Пропустити
            </button>

            {!isFirst && (
              <button
                type="button"
                onClick={() => setCurrentStepIdx((prev) => Math.max(0, prev - 1))}
                className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#1a202c] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Назад</span>
              </button>
            )}

            {!isLast ? (
              <button
                type="button"
                onClick={() =>
                  setCurrentStepIdx((prev) => Math.min(GUIDE_STEPS.length - 1, prev + 1))
                }
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              >
                <span>Далі</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Завершити ознайомлення</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
