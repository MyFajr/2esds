/**
 * Russian UI strings for 2ESDS (owner language = Russian, P0 localization).
 * English keys remain as identifiers; values are user-facing RU text.
 */
export const RU = {
	appName: "2ESDS",
	back: "Назад",
	home: "Главная",
	menu: "Меню",
	search: "Поиск",
	filters: "Фильтры",
	closeFilters: "Закрыть фильтры",
	resetFilters: "Сбросить фильтры",
	favoritesOnly: "Только избранное",
	recentsOnly: "Только недавние",
	// Bottom navigation
	navPalettes: "Палитры",
	navBackgrounds: "Фоны",
	navFavorites: "Избранное",
	navRecents: "Недавние",
	navMenu: "Меню",
	// Home / library
	libraryHome: "Библиотека",
	libraryHomeDesc: "Палитры, фоны, избранное и недавние.",
	paletteLibrary: "Библиотека палитр",
	backgroundLibrary: "Библиотека фонов",
	importZip: "Импорт ZIP",
	exportZip: "Экспорт ZIP",
	activityHistory: "История действий",
	operationReport: "Отчёт об операции",
	settingsHelp: "Настройки / Справка",
	settingsHelpDesc: "Справка сессии. Сохранение предпочтений — Stage 7.",
	copyDiagnostics: "Копировать диагностику",
	// Catalog
	itemsPage: (total: number, page: number, pages: number) =>
		`${total} эл. · стр. ${page}/${pages}`,
	sortName: "По имени",
	sortUpdated: "По дате изменения",
	layoutGrid: "Сетка",
	layoutList: "Список",
	densityLarge: "Очень крупные",
	densityComfortable: "Крупные",
	densityCompact: "Компактные",
	apply: "Применить",
	favorite: "В избранное",
	unfavorite: "Убрать из избранного",
	preview: "Просмотр",
	details: "Подробности",
	categories: "Категории",
	allCategories: "Все категории",
	manageCategories: "Управлять категориями",
	albumsTitle: "Альбомы",
	albumEmpty: "Пустой альбом",
	createCategory: "Создать категорию",
	selectionTitle: "Режим выделения",
	selectAll: "Выделить все в выдаче",
	invertSelection: "Инвертировать",
	clearSelection: "Снять выделение",
	exitSelection: "Выйти из выделения",
	bulkFavorite: "В избранное",
	bulkUnfavorite: "Убрать из избранного",
	bulkTrash: "В корзину",
	selectedCount: (n: number) => `Выбрано: ${n}`,
	// Feedback
	backOk: "Назад",
	leftEditor: "Редактор закрыт",
	draftDirty: "Черновик изменён — остаёмся (безопасный режим). Сбросить, чтобы выйти.",
	noReturnSafe: "Назад",
	// Selection
	selectionMode: "Выделение",
	// Empty
	emptyLibrary: "Библиотека пуста",
	emptyFavorites: "Нет избранного",
	emptyRecents: "Нет недавних",
} as const;

export type RuKey = keyof typeof RU;
