export const services = [
  {
    slug: 'used-tires',
    icon: '🛞',
    title: 'Used Tires',
    price: 'Call for pricing',
    description:
      'Shop inspected used tires in Chicago for cars, trucks and SUVs. Call City Tire on Lincoln Avenue to check your size and get a price.',
    detail:
      'Our stock changes daily. Have the size printed on the side of your current tire ready when you call, such as 205/55R16. Let us know how many you need and whether you need installation.',
    question: 'Can I get a price before driving over?',
    answer:
      'Yes. Call with your tire size and ask about the available brands, condition and installed price.',
  },
  {
    slug: 'tire-plugs',
    icon: '🔧',
    title: 'Tire Plugs & Repair',
    price: 'Starting at $20',
    description:
      'Visit City Tire in Chicago for a flat tire inspection. Our team will check the puncture and explain your repair or replacement options.',
    detail:
      'Tell us where you noticed the leak and whether the tire has been driven flat. We inspect the tire before quoting the work.',
    question: 'Can every puncture be repaired?',
    answer:
      'Repair depends on the location and extent of the damage. Our team can explain the options after inspecting the tire.',
  },
  {
    slug: 'installation',
    icon: '⚙️',
    title: 'Tire Installation',
    price: 'Starting at $25/tire',
    description:
      'Get tires mounted on your existing rims at City Tire Repair Shop in Chicago. Call for pricing on passenger cars and light trucks.',
    detail:
      'Call with the size, vehicle and number of tires you need mounted. Ask about balancing and any additional charges so you have the full price before work starts.',
    question: 'Can I bring my own tires?',
    answer: 'Call with the tire and wheel sizes so we can confirm fit and service availability.',
  },
  {
    slug: 'balancing',
    icon: '⚖️',
    title: 'Tire Balancing',
    price: 'Starting at $15/tire',
    description:
      'Get computer-assisted wheel balancing at City Tire on North Lincoln Avenue in Chicago. Walk in or call for current wait times.',
    detail:
      'Tell us when you notice vibration and whether the tires or wheels were recently changed. We will check the balance and discuss next steps.',
    question: 'How much will balancing cost?',
    answer: 'Pricing starts at $15 per tire. Let us know how many wheels you want checked when you call.',
  },
  {
    slug: 'seasonal-change',
    icon: '🔄',
    title: 'Seasonal Tire Change',
    price: 'Call for pricing',
    description:
      'Change between summer and winter tires at City Tire Repair Shop in Chicago. Call ahead for seasonal availability, wait times and pricing.',
    detail:
      'Tell us whether your seasonal set is already mounted on wheels. A complete wheel change and a tire remount require different work, so we quote them separately.',
    question: 'When should I come in?',
    answer: 'Call before bringing in your set. We can confirm the current wait and explain what to bring.',
  },
];
export const routes = {
  '/': [
    'City Tire Repair Shop | Affordable Used Tires in Chicago',
    'Call City Tire Repair Shop for used tires, flat repairs, installation and balancing at 5112 N Lincoln Ave in Chicago. Walk-ins welcome.',
  ],
  '/about': [
    'About City Tire Repair Shop | Chicago',
    'Meet the family behind City Tire Repair Shop, serving Chicago drivers on North Lincoln Avenue since 2005.',
  ],
  '/contact': [
    'Contact City Tire Repair Shop | Hours & Directions',
    'Find City Tire at 5112 N Lincoln Ave, Chicago. Check shop hours, get directions or call (773) 271-6009.',
  ],
  '/services': [
    'Tire Services & Prices | City Tire Chicago',
    'Compare starting prices for tire repair, mounting and balancing. Call for used tires and seasonal tire changes in Chicago.',
  ],
  ...Object.fromEntries(
    services.map((s) => [
      '/services/' + s.slug,
      [s.title + ' in Chicago | City Tire Repair Shop', s.description],
    ]),
  ),
};
export const canonical = 'https://www.citytireshop.com';
