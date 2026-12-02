/**
 * English messages. This file defines the shape every other language must follow (see `Messages`).
 * Plain text is a string; text with values in it is a function; text with formatting is JSX.
 */

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const en = {
  appTitle: 'Đà Lạt Trip Planner',

  common: {
    add: 'Add',
    edit: 'Edit',
    delete: 'Delete',
    remove: 'Remove',
    close: 'Close',
    cancel: 'Cancel',
    save: 'Save',
    saved: 'Saved',
    saving: 'Saving…',
    saveChanges: 'Save changes',
    tryAgain: 'Try again',
    yourName: 'Your name',
    yourNameRequired: 'Your name *',
    namePlaceholder: 'e.g. Duy',
    everyone: 'Everyone',
    addMembers: 'Add members',
    somethingWentWrong: 'Something went wrong',
    /** "Day 3" in a trip */
    dayN: (n: number) => `Day ${n}`,
    plans: (n: number) => plural(n, 'plan', 'plans'),
    planWord: (n: number): string => (n === 1 ? 'plan' : 'plans'),
    people: (n: number) => plural(n, 'person', 'people'),
    members: (n: number) => plural(n, 'member', 'members'),
    days: (n: number) => plural(n, 'day', 'days'),
    and: 'and',
  },

  categories: {
    sightseeing: 'Sightseeing',
    food: 'Food',
    cafe: 'Café',
    activity: 'Activity',
    transport: 'Transport',
    stay: 'Stay',
    shopping: 'Shopping',
    other: 'Other',
  },

  time: {
    justNow: 'just now',
    secondsAgo: (s: number) => `${s}s ago`,
    minutesAgo: (m: number) => `${m} min ago`,
    datesNotSet: 'Dates not set',
    until: (date: string) => `Until ${date}`,
  },

  app: {
    loadFailed: "Couldn't load trips",
    loading: 'Loading trips…',
    setupHint: (
      <>
        On Vercel: open your project → <b>Storage</b> → connect a <b>Supabase</b> database, then redeploy. Running
        locally: put <code>DATABASE_URL</code> in <code>.env.local</code> and restart <code>npm run dev</code>.
      </>
    ),
    demoBanner: (
      <>
        <b>Demo mode:</b> trips are saved only in this browser. To use the shared database, add <code>DATABASE_URL</code>{' '}
        to <code>.env.local</code> (see README.md).
      </>
    ),
  },

  header: {
    syncFailed: 'Sync failed',
    synced: (when: string) => `Synced ${when}`,
    loading: 'Loading…',
    refreshNow: 'Refresh now',
    refreshLabel: (status: string) => `Refresh. ${status}`,
    changeName: 'Change your name',
    language: 'Language',
  },

  nameDialog: {
    title: "What's your name?",
    hint: 'Shown next to the plans you add, so your friends know who suggested what.',
  },

  tripList: {
    title: 'Trips',
    intro: 'Plan together. Everyone with the link can add ideas, places and times.',
    newTrip: 'New trip',
    empty: 'No trips yet',
    emptyHint: 'Create the first trip, then share the link with your friends.',
    past: 'Past trips',
    tomorrow: 'Tomorrow',
    inDays: (n: number) => `In ${n} days`,
    now: 'Happening now',
  },

  trip: {
    notFound: 'Trip not found',
    notFoundHint: 'It may have been deleted, or the link is incomplete.',
    seeAll: 'See all trips',
    back: 'All trips',
    deleteTitle: 'Delete this trip?',
    deleteMessage: (name: string, planCount: number) =>
      `"${name}"${planCount ? ` and its ${plural(planCount, 'plan', 'plans')}` : ''} will be deleted for everyone. This can't be undone.`,
    deleteFailed: (error: string) => `Couldn't delete the trip: ${error}`,
    deleted: 'Trip deleted',
    deletePlanTitle: 'Delete this plan?',
    deletePlanMessage: (title: string) => `"${title}" will be removed for everyone.`,
    deletePlanFailed: (error: string) => `Couldn't delete: ${error}`,
    linkCopied: 'Link copied. Send it to your friends!',
    copyFailed: "Couldn't copy. Copy the link from the address bar instead.",
    shareLink: 'Share link',
    editTrip: 'Edit trip',
    deleteTrip: 'Delete trip',
    estimatedTotal: 'estimated total',
    visitedCount: (n: number) => `${n} visited`,
    membersWord: 'members',
    contributorsWord: 'contributors',
    sections: 'Trip sections',
    tabPlans: 'Plans',
    tabDeposits: 'Deposits',
    tabSplit: 'Split costs',
    filterByCategory: 'Filter by category',
    all: 'All',
    addPlan: 'Add plan',
    noPlans: 'No plans yet',
    noPlansHint: 'Add the first idea: a place to see, food to try, or how to get there.',
    dayEmpty: 'Nothing planned yet. Add something.',
    ideas: 'Ideas, no date yet',
    addIdea: 'Add idea',
    ideasEmpty: 'Not sure when yet? Drop the idea here.',
  },

  ideas: {
    hint: 'Tap the heart on the places you want to go.',
    hintWithDays: 'Tap the heart on the places you want to go. Know when? Use the calendar button to put an idea on a day.',
    sortLabel: 'Sort ideas',
    sortNewest: 'Newest',
    sortVotes: 'Most votes',
    wantToGo: 'Want to go',
    vote: 'Vote: I want to go here',
    unvote: 'Take back your vote',
    voteAria: (title: string, n: number) => `Want to go to ${title} (${plural(n, 'vote', 'votes')})`,
    voteNameHint: 'Votes show your name, so everyone can see who wants to go where.',
    voteFailed: (error: string) => `Couldn't save your vote: ${error}`,
    pickDay: 'Pick a day',
    pickDayAria: (title: string) => `Pick a day for "${title}"`,
    free: 'free',
    moved: (title: string, day: string) => `"${title}" moved to ${day}`,
    moveFailed: (error: string) => `Couldn't move it: ${error}`,
    pagesLabel: 'Ideas pages',
  },

  pager: {
    showing: (first: number, last: number, total: number) => `${first}–${last} of ${total}`,
    previous: 'Previous page',
    next: 'Next page',
    page: (n: number) => `Page ${n}`,
  },

  tripForm: {
    newTitle: 'New trip',
    editTitle: 'Edit trip',
    name: 'Trip name *',
    namePlaceholder: 'e.g. Đà Lạt with friends',
    destination: 'Destination',
    destinationPlaceholder: 'e.g. Đà Lạt, Lâm Đồng',
    startDate: 'Start date',
    endDate: 'End date',
    description: 'Description',
    descriptionPlaceholder: 'Budget, meeting point, anything everyone should know…',
    create: 'Create trip',
    errorName: 'Give the trip a name.',
    errorWho: 'Add your name so friends know who created this.',
    errorDates: 'The end date is before the start date.',
    errorDuplicateMember: (name: string) => `Two members are called "${name}". Add an initial to tell them apart.`,
  },

  members: {
    label: 'Members',
    hint: "who's coming; costs are split between them",
    tooMany: (max: number) => `A trip can have up to ${max} members.`,
    duplicates: (names: string) => `Already on the list: ${names}.`,
    nameAria: (n: number) => `Member ${n} name`,
    removeAria: (name: string) => `Remove ${name}`,
    memberN: (n: number) => `member ${n}`,
    addSomeoneElse: 'Add someone else',
    namesPlaceholder: 'Names, e.g. An, Bình, Chi',
    /** Why a member can't be removed (see memberInUseMessage). */
    inUse: {
      paidOrShares: 'paid for or shares',
      paid: 'paid for',
      shares: 'shares',
      more: (n: number) => ` and ${n} more`,
      deposit: (amount: string) => `has a ${amount} deposit`,
      holder: 'holds the deposits',
      fixPlans: (n: number) => `change ${n === 1 ? 'that plan' : 'those plans'}`,
      fixDeposit: 'set their deposit to 0',
      fixHolder: 'choose someone else to hold the money',
      sentence: (name: string, reasons: string, fixes: string) => `${name} ${reasons}. First ${fixes}, then remove them.`,
    },
  },

  planForm: {
    addTitle: 'Add a plan',
    editTitle: 'Edit plan',
    what: "What's the plan? *",
    whatPlaceholder: 'e.g. Sunrise at Langbiang peak',
    category: 'Category',
    day: 'Day',
    outsideTrip: 'outside the trip',
    noDate: 'No date yet',
    noDateHint: 'just an idea',
    noDateIdea: 'No date yet (idea)',
    time: 'Time',
    location: 'Location',
    locationPlaceholder: 'Place name, address or Google Maps link',
    cost: 'Cost',
    costHint: 'total for the group, not per person',
    costPlaceholder: 'e.g. 150000',
    addMembersFirst: 'To split costs, add the people on this trip first (Split costs tab, or Edit trip).',
    paidBy: 'Paid by',
    nobodyYet: 'Nobody yet',
    fund: 'Deposit fund',
    heldBy: (name: string) => `held by ${name}`,
    splitBetween: 'Split between',
    nobodySelected: 'Nobody selected.',
    perPerson: (amount: string, people: string) => `${amount} each · ${people}`,
    notes: 'Notes',
    notesPlaceholder: 'Links, booking info, what to bring…',
    photos: 'Photos',
    photosHint: 'receipts, bills, bank QR codes…',
    uploading: 'Uploading photos…',
    submitAdd: 'Add plan',
    errorTitle: 'What is the plan? Add a title.',
    errorWho: 'Add your name so friends know who suggested this.',
    errorCost: 'Cost should be a number.',
    errorSplit: 'Pick at least one person to split the cost between.',
    errorUploading: 'Please wait until the photos finish uploading.',
  },

  planCard: {
    openLink: 'Open link',
    viewPhoto: (n: number, count: number) => `View photo ${n} of ${count}`,
    paidFromFund: 'Paid from deposits',
    paidBy: (name: string) => `Paid by ${name}`,
    split: (names: string) => `Split: ${names}`,
    addedBy: (name: string) => `Added by ${name}`,
    editedBy: (name: string) => `· edited by ${name}`,
    editAria: (title: string) => `Edit ${title}`,
    deleteAria: (title: string) => `Delete ${title}`,
    visited: "We've been here",
    visitedBadge: 'Visited',
    visitedAria: (title: string) => `We've been to ${title}`,
    visitedFailed: (error: string) => `Couldn't save the tick: ${error}`,
  },

  /** Dropdown, date and time pickers, and the confirm dialog. */
  pickers: {
    choose: 'Choose…',
    pickDate: 'Pick a date',
    today: 'Today',
    clear: 'Clear',
    clearDate: 'Clear date',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    anyTime: 'Any time',
    clearTime: 'Clear time',
    chooseTime: 'Choose a time',
    hour: 'Hour',
    minute: 'Minute',
    now: 'Now',
    ok: 'OK',
  },

  photos: {
    tooMany: (max: number) => `You can add up to ${max} photos per plan.`,
    alt: (n: number) => `Photo ${n}`,
    removeAria: (n: number) => `Remove photo ${n}`,
    uploading: 'Uploading…',
    viewerLabel: (title: string, n: number, count: number) => `${title}: photo ${n} of ${count}`,
    viewerAlt: (title: string, n: number) => `${title}, photo ${n}`,
    openOriginal: 'Open original',
    previous: 'Previous photo',
    next: 'Next photo',
    cantRead: (file: string) => `Can't read "${file}". Please choose a JPG or PNG photo.`,
    noCanvas: 'Your browser cannot process images.',
    cantProcess: (file: string) => `Couldn't process "${file}".`,
    readFailed: 'Could not read the image.',
  },

  deposits: {
    emptyTitle: "Who's putting money in?",
    emptyHint: 'Add the people on this trip first, then enter how much each person deposits.',
    title: 'Deposits',
    intro: (
      <>
        Money each person puts into the group fund. To pay a plan with it, edit the plan and choose{' '}
        <b>Paid by → Deposit fund</b>. The Split costs tab then shows who adds money and who gets some back.
      </>
    ),
    holder: 'Who holds the money?',
    notChosen: 'Not chosen yet',
    sameAmount: 'Same amount for everyone',
    fillPlaceholder: 'e.g. 2000000',
    fillAria: (currency: string) => `Amount for everyone (${currency})`,
    fill: 'Fill',
    holdsMoney: 'holds the money',
    notANumber: 'Not a number',
    total: 'Total deposits',
    undo: 'Undo changes',
    saveButton: 'Save deposits',
    savedToast: 'Deposits saved',
    errorFill: 'Type an amount to give everyone, e.g. 2000000.',
    errorAmount: (name: string) => `${name}'s deposit should be a number (0 or more).`,
    errorWho: 'Add your name so friends know who changed the deposits.',
    fundTitle: 'The fund',
    fundHolder: (name: string) => `${name} holds the money.`,
    fundNoHolder: 'Nobody is chosen to hold the money yet.',
    fundUnsaved: "Includes changes you haven't saved yet.",
    collected: 'Deposited',
    spent: 'Spent from it',
    left: 'Left now',
    unpaid: (amount: string) => `Plans not paid yet: ${amount}.`,
    unpaidLeftOver: (amount: string) =>
      `If they're paid from the fund, ${amount} will be left over. Split costs shows who gets what back.`,
    unpaidShort: (amount: string) =>
      `If they're paid from the fund, it will be ${amount} short. Split costs shows who adds what.`,
  },

  split: {
    emptyTitle: "Who's coming?",
    emptyHint:
      "Add the people on this trip. Each plan's cost is then split between them, and you'll see how much everyone pays and who owes whom.",
    idea: 'Idea',
    copied: 'Summary copied. Paste it in your group chat!',
    copyFailed: "Couldn't copy. Your browser blocked it.",
    members: 'Members',
    copySummary: 'Copy summary',
    copy: 'Copy',
    totals: 'Totals',
    totalCosts: 'Total costs',
    deposits: 'Deposits',
    paidSoFar: 'Paid so far',
    notPaidYet: 'Not paid yet',
    eachPays: 'What each person pays',
    eachPaysHint: 'Their part of every plan with a cost, paid or not.',
    nothingPaid: 'hasn’t paid for anything',
    getsBack: (amount: string) => `gets back ${amount}`,
    owes: (amount: string) => `owes ${amount}`,
    even: 'even',
    fund: (holder: string | null) => `Deposit fund${holder ? ` (${holder})` : ''}`,
    deposit: (amount: string) => `deposit ${amount}`,
    noDeposit: 'no deposit',
    paid: (amount: string) => `paid ${amount}`,
    settleUp: 'Settle up',
    settleWithFund: (holder: string | null) =>
      `Everyone settles with the deposit fund${holder ? `, held by ${holder}` : ''}: deposit + what they paid − their share.`,
    settleFewest: "The fewest payments to make everyone even, counting what's been paid so far.",
    nobodyPaid: (
      <>
        Nobody has paid for anything yet. When someone pays, edit that plan and choose <b>Paid by</b>.
      </>
    ),
    allEven: 'Everyone is even. 🎉',
    pays: 'pays',
    unpaidIncluded: (amount: string, plans: string) =>
      `Includes ${amount} (${plans}) not paid yet, counted as paid from the deposits.`,
    unpaidExcluded: (amount: string, plans: string) => `${amount} (${plans}) isn't paid yet, so it's not in this list.`,
    chooseHolder: 'Choose who holds the money in the Deposits tab.',
    expenses: 'Expenses',
    expensesHint: (plans: string) => `${plans} with a cost. Tap one to change who paid or who shares it.`,
    noExpenses: 'No plan has a cost yet.',
    paidFromFund: 'Paid from deposits',
    personPaid: (name: string) => `${name} paid`,
    everyoneCount: (n: number) => `Everyone (${n})`,
    each: (amount: string) => `${amount} each`,
    /** The plain-text summary copied for the group chat. */
    summary: {
      title: (trip: string) => `💰 ${trip}: costs`,
      total: (amount: string, people: string) => `Total ${amount} · ${people}`,
      fund: (collected: string, holder: string | null, spent: string, left: string) =>
        `Deposits ${collected}${holder ? ` (held by ${holder})` : ''} · spent ${spent} · left ${left}`,
      eachPays: 'What each person pays:',
      settleUp: 'Settle up:',
      nobodyPaid: 'Nobody has paid for anything yet.',
      allEven: 'Everyone is even.',
      unpaid: (amount: string, plans: string, fromFund: boolean) =>
        `Not paid yet: ${amount} (${plans})${fromFund ? ', counted as paid from the deposits' : ''}`,
    },
  },

  /** Error messages, by the `code` the server sends with an error. Others show the server's own text. */
  serverErrors: {
    item_gone: 'This item no longer exists. Someone may have deleted it.',
    trip_gone: 'This trip no longer exists. Someone may have deleted it.',
    duplicate_id: 'An item with this id already exists.',
    no_database: 'No database is connected (neither POSTGRES_URL nor DATABASE_URL is set).',
    no_photo_storage: 'Photo storage is not connected (no Vercel Blob store).',
    photo_too_large: 'Photo is too large (max 4 MB).',
    bad_image_type: 'Only JPG, PNG, WebP or GIF images can be uploaded.',
    request_too_large: 'Request is too large.',
    server_error: 'Something went wrong on the server. Please try again.',
  },

  network: {
    offline: "Couldn't reach the server. Check your internet connection.",
    apiNotFound: (url: string) =>
      `The API was not found at ${url}. Is the app deployed on Vercel (or running with npm run dev)?`,
    tooLarge: 'That file is too large.',
    serverError: (status: number) => `Server error (HTTP ${status}).`,
    storageFull:
      'Browser storage is full. In demo mode photos are kept in the browser; remove some, or connect the database.',
  },
};

export type Messages = typeof en;
