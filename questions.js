/* ==========================================================================
   تلميح (Talmee7) — Curated Arabic Question Bank Aggregator
   6 Categories x 3 Levels x 20 Questions = 360 Curated Questions
   ========================================================================== */

(() => {
  const banks = window.TALMEE7_BANKS || {};

  window.TALMEE7_DATA = {
    LEVEL_META: {
      1: { name: 'المستوى 1: سهل', short: 'سهل', target: 20, unlockPts: 0 },
      2: { name: 'المستوى 2: متوسط', short: 'متوسط', target: 20, unlockPts: 8 },
      3: { name: 'المستوى 3: صعب', short: 'صعب', target: 20, unlockPts: 8 }
    },

    CATEGORIES: [
      { id: 'countries', name: 'دول ومعالم', icon: '🌍', gradClass: 'grad-countries' },
      { id: 'prophets', name: 'الأنبياء والرسل', icon: '🕌', gradClass: 'grad-prophets' },
      { id: 'companions', name: 'الصحابة', icon: '⚔️', gradClass: 'grad-companions' },
      { id: 'animals', name: 'حيوانات', icon: '🦁', gradClass: 'grad-animals' },
      { id: 'science', name: 'اختراعات وعلوم', icon: '💡', gradClass: 'grad-science' },
      { id: 'food', name: 'أكلات ومشروبات', icon: '🍽️', gradClass: 'grad-food' }
    ],

    BASE_QUESTIONS: [
      ...(banks.countries || []),
      ...(banks.prophets || []),
      ...(banks.companions || []),
      ...(banks.animals || []),
      ...(banks.science || []),
      ...(banks.food || [])
    ]
  };
})();
