/* Zest — demo catalogue. All shows, hosts and episodes are fictional. */
(function () {
  // Deterministic pseudo-random so the catalogue is stable between reloads.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  const CATEGORIES = [
    { id: 'tech', name: 'Technology', color: '#8BC34A' },
    { id: 'comedy', name: 'Comedy', color: '#FF8A65' },
    { id: 'crime', name: 'True Crime', color: '#9575CD' },
    { id: 'business', name: 'Business', color: '#4FC3F7' },
    { id: 'health', name: 'Health & Fitness', color: '#4DB6AC' },
    { id: 'science', name: 'Science', color: '#64B5F6' },
    { id: 'history', name: 'History', color: '#D4A373' },
    { id: 'society', name: 'Society & Culture', color: '#F06292' },
    { id: 'sports', name: 'Sports', color: '#FFB74D' },
    { id: 'education', name: 'Education', color: '#AED581' },
  ];

  const TITLE_POOL = {
    tech: ['The chip shortage, explained', 'Is AI eating software?', 'Open source money', 'Building in public', 'The browser wars return', 'Quantum, for real this time', 'Why your phone is so fast', 'Startups that refused VC'],
    comedy: ['We tried a silent retreat', 'Worst first jobs', 'Our parents rate our cooking', 'Airport stories', 'The group chat tribunal', 'Unpopular opinions', 'Live from the basement', 'We rank breakfasts'],
    crime: ['The vanishing at Pier 9', 'A forger’s confession', 'The lighthouse letters', 'Cold case: Route 40', 'The art heist nobody noticed', 'Twelve minutes of silence', 'The last train out', 'The double life of a mayor'],
    business: ['How a lemonade stand scaled', 'Pricing is a superpower', 'Remote teams that work', 'The founder burnout trap', 'Reading a balance sheet', 'Negotiation basics', 'Brands that came back', 'What investors really ask'],
    health: ['Sleep like you mean it', 'The truth about stretching', 'Walking is underrated', 'Eating for focus', 'Breathwork 101', 'Strength after 40', 'Habits that stick', 'Stress and the gut'],
    science: ['What is dark matter?', 'Octopus intelligence', 'The chemistry of rain', 'Why the sky is blue', 'Volcano season', 'Inside a cell', 'Time and gravity', 'Life on icy moons'],
    history: ['The silk roads', 'Forgotten empires', 'The printing revolution', 'Lost cities of the desert', 'Maps that changed the world', 'The first Olympic games', 'Pirates and privateers', 'The great library'],
    society: ['Why we gossip', 'Loneliness in big cities', 'The meaning of home', 'Food and identity', 'Raising teens online', 'Rituals we forgot', 'The four-day week', 'Being a good neighbour'],
    sports: ['Underdogs of the season', 'The science of the sprint', 'Coaching legends', 'Fans who changed the game', 'Inside the locker room', 'The comeback kids', 'Rules that make no sense', 'Draft day drama'],
    education: ['Learn faster with spacing', 'Grammar myths', 'Math without fear', 'How to take notes', 'A beginner’s guide to Latin', 'Teaching your kids to code', 'The art of asking questions', 'Memory palaces'],
  };

  const DESC_POOL = [
    'In this episode we dig into the story behind the headlines and talk to people who were there.',
    'A relaxed conversation with plenty of tangents, a few surprises and one strong opinion.',
    'We break it down step by step so you can explain it to a friend afterwards.',
    'Listener questions, a guest expert, and the thing we got wrong last week.',
    'A deep dive with research, interviews and a little bit of field recording.',
  ];

  const SHOW_SEEDS = [
    ['Citrus Circuit', 'Maya Okafor', 'tech', ['#F9E866', '#7BC950'], 'Weekly'],
    ['Byte Size Morning', 'Leo Brandt', 'tech', ['#C6F6D5', '#2F855A'], 'Daily'],
    ['Pith & Punchlines', 'The Zesty Three', 'comedy', ['#FFD6A5', '#FF7B54'], 'Weekly'],
    ['Low Battery Comedy', 'Sam & Ines', 'comedy', ['#FFE5EC', '#FB6F92'], 'Weekly'],
    ['The Lemon Files', 'Harriet Vance', 'crime', ['#E0C3FC', '#4B3F72'], 'Bi-weekly'],
    ['Midnight Ledger', 'Corin Hale', 'crime', ['#2B2D42', '#8D99AE'], 'Weekly'],
    ['Squeeze the Market', 'Priya Nair', 'business', ['#BDE0FE', '#1D4E89'], 'Weekly'],
    ['Small Shop, Big Ideas', 'Tomás Rivera', 'business', ['#FDFFB6', '#E9C46A'], 'Weekly'],
    ['Fresh Squeeze Health', 'Dr. Ana Lindqvist', 'health', ['#CAFFBF', '#2A9D8F'], 'Weekly'],
    ['Slow Mornings', 'June Park', 'health', ['#FFF1C1', '#F4A261'], 'Weekly'],
    ['Zest of Science', 'Dr. Kofi Mensah', 'science', ['#A0C4FF', '#3A0CA3'], 'Weekly'],
    ['Pocket Universe', 'Elena Rossi', 'science', ['#03045E', '#90E0EF'], 'Monthly'],
    ['Rind of Time', 'Arthur Clemens', 'history', ['#EDE0D4', '#7F5539'], 'Weekly'],
    ['The Long Table', 'Noor Haddad', 'society', ['#FFC8DD', '#9D4EDD'], 'Weekly'],
    ['Extra Time', 'Jonah Wells', 'sports', ['#FFE066', '#F25C54'], 'Twice weekly'],
    ['Study Hall Radio', 'Ms. Ada Fernandes', 'education', ['#D8F3DC', '#40916C'], 'Weekly'],
  ];

  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const EPISODES = {};
  const SHOWS = SHOW_SEEDS.map(([title, host, cat, colors, freq], i) => {
    const id = slug(title);
    const count = 8 + Math.floor(rnd() * 6);
    const episodes = [];
    const titles = TITLE_POOL[cat];
    let date = new Date('2026-12-11T06:00:00Z').getTime() - i * 86400000 * 0.7;
    for (let n = count; n >= 1; n--) {
      const epId = `${id}-e${n}`;
      const ep = {
        id: epId,
        showId: id,
        number: n,
        title: `${titles[(n + i) % titles.length]}${n > titles.length ? ' (Part 2)' : ''}`,
        description: pick(DESC_POOL) + ' ' + pick(DESC_POOL),
        duration: (18 + Math.floor(rnd() * 58)) * 60 + Math.floor(rnd() * 60),
        date: new Date(date).toISOString(),
        explicit: cat === 'comedy' && rnd() > 0.6,
      };
      EPISODES[epId] = ep;
      episodes.push(epId);
      date -= 86400000 * (freq === 'Daily' ? 1 : freq === 'Monthly' ? 30 : 7);
    }
    return {
      id, title, host, cat, colors, freq,
      description: `${title} is a ${freq.toLowerCase()} ${CATEGORIES.find(c => c.id === cat).name.toLowerCase()} podcast hosted by ${host}. ${pick(DESC_POOL)}`,
      rating: (4 + rnd() * 0.9).toFixed(1),
      ratings: Math.floor(200 + rnd() * 20000),
      episodes,
    };
  });

  window.ZEST_DATA = { CATEGORIES, SHOWS, EPISODES };
})();
