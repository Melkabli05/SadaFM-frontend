async (page) => {
  const CLIENT_ID = 'YOUR_AUTH0_CLIENT_ID';
  const AUDIENCE = 'YOUR_AUTH0_AUDIENCE';
  const nowSec = Math.floor(Date.now() / 1000);
  const nowMs = Date.now();

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (!url.includes('livekit') && !url.startsWith('ws')) {
      failedRequests.push(`${req.method()} ${url}: ${req.failure()?.errorText || 'failed'}`);
    }
  });

  async function installAuthAndRoutes(options) {
    const { userId, role, hostId, initialActivity, initialPoll, gamification } = options;

    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await page.context().addCookies([
      {
        name: `auth0.${CLIENT_ID}.is.authenticated`,
        value: 'true',
        domain: 'localhost',
        path: '/',
      },
    ]);

    await page.addInitScript(
      ({ clientId, audience, exp, uid }) => {
        const names = { u1: 'Tariq', u4: 'Sami', u12: 'Ziad' };
        const userPayload = {
          sub: `auth0|${uid}`,
          name: names[uid] || 'Player',
          nickname: uid,
          'https://sadafm.app/user_id': uid,
        };
        const idEntry = {
          id_token: 'mock.id.token',
          decodedToken: {
            user: userPayload,
            claims: { __raw: 'mock.id.token', ...userPayload },
          },
        };
        const scope = 'openid profile email offline_access';
        const tokenKey = `@@auth0spajs@@::${clientId}::${audience}::${scope}`;
        const tokenEntry = {
          body: {
            client_id: clientId,
            audience,
            scope,
            access_token: 'mock.access.token',
            id_token: 'mock.id.token',
            expires_in: 86400,
            token_type: 'Bearer',
            decodedToken: { user: userPayload },
          },
          expiresAt: exp + 86400,
        };
        localStorage.setItem(`@@auth0spajs@@::${clientId}::@@user@@`, JSON.stringify(idEntry));
        localStorage.setItem(tokenKey, JSON.stringify(tokenEntry));
      },
      { clientId: CLIENT_ID, audience: AUDIENCE, exp: nowSec, uid: userId },
    );

    const participants = [
      { id: 'u1', displayName: 'Tariq (طارق)', username: 'tariq', nativeLanguage: 'ar-EG', countryCode: 'EG' },
      { id: 'u2', displayName: 'Nadia', username: 'nadia', nativeLanguage: 'en-US', countryCode: 'US' },
      { id: 'u3', displayName: 'Maya', username: 'maya', nativeLanguage: 'fr-FR', countryCode: 'FR' },
      { id: 'u4', displayName: 'Sami (سامي)', username: 'sami', nativeLanguage: 'ar-MA', countryCode: 'MA' },
      { id: 'u5', displayName: 'Lina', username: 'lina', nativeLanguage: 'ja-JP', countryCode: 'JP' },
      { id: 'u6', displayName: 'Omar', username: 'omar', nativeLanguage: 'de-DE', countryCode: 'DE' },
      { id: 'u7', displayName: 'Yara', username: 'yara', nativeLanguage: 'es-ES', countryCode: 'ES' },
      { id: 'u8', displayName: 'Kareem', username: 'kareem', nativeLanguage: 'ar-LB', countryCode: 'LB' },
      { id: 'u9', displayName: 'Elena', username: 'elena', nativeLanguage: 'it-IT', countryCode: 'IT' },
      { id: 'u10', displayName: 'Kenji', username: 'kenji', nativeLanguage: 'ja-JP', countryCode: 'JP' },
      { id: 'u11', displayName: 'Sofia', username: 'sofia', nativeLanguage: 'pt-BR', countryCode: 'BR' },
      { id: 'u12', displayName: 'Ziad (زياد)', username: 'ziad', nativeLanguage: 'ar-JO', countryCode: 'JO' },
    ];

    let revision = 1;
    let currentActivity = initialActivity;
    let currentPoll = initialPoll;
    let myGuess = null;
    let myPollVote = null;

    await page.route('https://YOUR_AUTH0_DOMAIN/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
    );

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;

      if (path.endsWith('/v1/users/me')) {
        const me = participants.find((p) => p.id === userId) || participants[0];
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: me.id,
            username: me.username,
            displayName: me.displayName,
            nativeLanguage: me.nativeLanguage,
            learningLanguages: [{ languageCode: 'en-US' }],
            countryCode: me.countryCode,
            bio: 'SadaFM member',
            socialStats: { followerCount: 10, followingCount: 5, followedByMe: false, followsMe: false },
          }),
        });
      }

      if (path.endsWith('/v1/users/batch')) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(participants) });
      }

      if (/\/v1\/users\/[^/]+\/presence/.test(path)) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ live: false, roomId: null }),
        });
      }

      if (path.endsWith('/v1/engagement-gamification/me')) {
        const stats = gamification.players.find((p) => p.userId === userId) || gamification.players[0];
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ stats, unlockedBadges: [], recentEvents: [] }),
        });
      }

      if (path.endsWith('/v1/voice-rooms/room-1/participants/join')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            room: {
              id: 'room-1',
              title: 'Cultural Trivia & Arabic Practice',
              topic: 'Global landmarks & everyday phrases',
              hostId,
              targetLanguage: 'en-US',
              nativeLanguage: 'ar-EG',
              maxStageSeats: 6,
              speakers: ['u1', 'u2', 'u3', 'u4'],
              participantCount: 12,
              handRaiseCount: 0,
              host: participants.find((p) => p.id === hostId) || participants[0],
              speakerProfiles: participants.slice(0, 4),
            },
            mediaUrl: 'wss://127.0.0.1:19999/rtc',
            mediaToken: 'mock-lk-token',
            role,
            isModerator: role === 'HOST',
            canPublishAudio: true,
            isChatMuted: false,
            snapshot: {
              speakers: participants.slice(0, 4).map((p) => ({
                userId: p.id,
                displayName: p.displayName,
                nativeLanguage: p.nativeLanguage,
                isReconnecting: false,
              })),
              audienceCount: 8,
              audience: {
                audiencePreview: participants.slice(4).map((p) => ({
                  userId: p.id,
                  displayName: p.displayName,
                  nativeLanguage: p.nativeLanguage,
                  isReconnecting: false,
                })),
                hasMoreAudience: false,
                nextCursor: null,
              },
              handRaiseQueue: [],
              moderators: [hostId],
              chat: {
                comments: [
                  {
                    id: 'c1',
                    authorId: 'u2',
                    type: 'TEXT',
                    content: 'Ready for a quick game!',
                    createdAt: new Date(nowMs - 20000).toISOString(),
                  },
                ],
                topic: 'Global landmarks & everyday phrases',
                muted: false,
                mutedUsers: [],
                reactions: [],
              },
              engagement: {
                revision,
                serverNow: Date.now(),
                activity: currentActivity,
                poll: currentPoll,
                myPollVote,
                myGuess,
                microMicEnabled: false,
                gamification,
                progressEvents: [],
              },
            },
          }),
        });
      }

      if (path.endsWith('/v1/voice-rooms/room-1/activity') && req.method() === 'POST') {
        const body = req.postDataJSON() || {};
        revision += 1;
        const t = Date.now();
        myGuess = null;
        if (body.type === 'QUIZ_ROUND') {
          currentActivity = {
            id: `act-quiz-${revision}`,
            type: 'QUIZ_ROUND',
            authorId: userId,
            startedAt: t,
            endsAt: t + (body.durationSeconds || 30) * 1000,
            prompt: body.prompt,
            options: body.options,
            answerIndex: null,
            counts: [0, 0, 0, 0],
            quizChain: body.quizChain
              ? {
                  currentNumber: 1,
                  totalCount: body.quizChain.items.length,
                  remainingCount: body.quizChain.items.length - 1,
                  categoryLabel: body.quizChain.categoryLabel,
                }
              : null,
          };
        } else if (body.type === 'WORD_CHALLENGE') {
          currentActivity = {
            id: `act-word-${revision}`,
            type: 'WORD_CHALLENGE',
            authorId: userId,
            startedAt: t,
            endsAt: t + 45000,
            prompt: body.prompt || 'عاصمة مصر وتشتهر بنهر النيل',
            wordMask: '_ _ _ _ _ _ _',
            revealedLettersCount: 0,
            wordGuesses: [],
          };
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            revision,
            serverNow: t,
            activity: currentActivity,
            poll: currentPoll,
            myPollVote,
            myGuess,
            gamification,
          }),
        });
      }

      if (path.endsWith('/guess') && req.method() === 'POST') {
        const body = req.postDataJSON() || {};
        revision += 1;
        myGuess = body.choice;
        if (currentActivity?.counts) {
          currentActivity.counts[body.choice] = (currentActivity.counts[body.choice] || 0) + 1;
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            revision,
            serverNow: Date.now(),
            activity: currentActivity,
            poll: currentPoll,
            myPollVote,
            myGuess,
            gamification,
          }),
        });
      }

      if (path.endsWith('/poll/vote') && req.method() === 'POST') {
        const body = req.postDataJSON() || {};
        revision += 1;
        myPollVote = body.choice;
        if (currentPoll) {
          if (body.choice === 'A') currentPoll.countA += 1;
          else currentPoll.countB += 1;
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            revision,
            serverNow: Date.now(),
            activity: currentActivity,
            poll: currentPoll,
            myPollVote,
            myGuess,
            gamification,
          }),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(path.includes('notifications') ? { items: [], unreadCount: 0 } : {}),
      });
    });
  }

  function makePlayers(tiedTop, withTwelve) {
    const base = [
      { userId: 'u1', points: tiedTop ? 220 : 240, quizPoints: 160, quizCorrectCount: 3, quizBestStreak: 3, truthsPoints: 60, wordPoints: 0, storyPoints: 0 },
      { userId: 'u2', points: 220, quizPoints: 140, quizCorrectCount: 2, quizBestStreak: 2, truthsPoints: 0, wordPoints: 80, wordSolvesCount: 2, wordFastestSolveSec: 3.1, storyPoints: 0 },
      { userId: 'u3', points: 175, quizPoints: 95, quizCorrectCount: 2, truthsPoints: 80, truthsBluffWinsCount: 1, wordPoints: 0, storyPoints: 0 },
      { userId: 'u4', points: 140, quizPoints: 90, quizCorrectCount: 2, truthsPoints: 50, wordPoints: 0, storyPoints: 0 },
      { userId: 'u5', points: 130, quizPoints: 130, quizCorrectCount: 2, truthsPoints: 0, wordPoints: 0, storyPoints: 0 },
      { userId: 'u6', points: 120, quizPoints: 120, quizCorrectCount: 2, truthsPoints: 0, wordPoints: 0, storyPoints: 0 },
    ];
    if (!withTwelve) return { players: base };
    return {
      players: [
        ...base,
        { userId: 'u7', points: 110, quizPoints: 110 },
        { userId: 'u8', points: 100, quizPoints: 100 },
        { userId: 'u9', points: 90, quizPoints: 90 },
        { userId: 'u10', points: 80, quizPoints: 80 },
        { userId: 'u11', points: 70, quizPoints: 70 },
        { userId: 'u12', points: 45, quizPoints: 45 },
      ],
    };
  }

  // ---- FLOW 1: HOST DESKTOP (1440x900) ----
  await installAuthAndRoutes({
    userId: 'u1',
    role: 'HOST',
    hostId: 'u1',
    initialActivity: null,
    initialPoll: null,
    gamification: makePlayers(true, true),
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://localhost:3000/room/room-1', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openActivitiesStudioBtn', { timeout: 15000 });
  await page.waitForTimeout(350);

  await page.click('#openActivitiesStudioBtn');
  await page.waitForSelector('#engagementStudioTitle', { timeout: 5000 });
  await page.getByRole('button', { name: /Quick quiz/i }).first().click();
  await page.waitForSelector('.studio-preview-card', { timeout: 5000 });
  await page.click('#togglePackAnswersBtn');
  await page.waitForTimeout(200);

  const hostStudioMetrics = await page.evaluate(() => {
    const dialog = document.querySelector('mat-dialog-container');
    const preview = document.querySelector('.studio-preview-card');
    const builderCol = document.querySelector('.studio-builder-col');
    const previewCol = document.querySelector('.studio-preview-col');
    const packOptions = document.getElementById('packOptionsDisclosure');
    return {
      dialogWidth: dialog ? Math.round(dialog.getBoundingClientRect().width) : 0,
      hasTwoColumns:
        Boolean(builderCol && previewCol) &&
        previewCol.getBoundingClientRect().left > builderCol.getBoundingClientRect().left,
      revealedSamplesCount: document.querySelectorAll('.studio-pack-sample-answer').length,
      packOptionsOpenByDefault: packOptions ? packOptions.open : null,
      previewText: preview?.textContent?.replace(/\s+/g, ' ').trim(),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  await page.screenshot({ path: '.playwright-cli/v3-host-desktop-studio.png' });

  // Launch Ready-Made Quiz Pack
  await page.click('#launchEngagementBtn');
  await page.waitForSelector('#activityStatusBar', { timeout: 5000 });
  await page.waitForTimeout(250);

  const hostActiveCardMetrics = await page.evaluate(() => ({
    statusBarPhase: document.getElementById('activityStatusBar')?.getAttribute('data-phase'),
    statusBarText: document.getElementById('activityStatusBar')?.textContent?.replace(/\s+/g, ' ').trim(),
    hasMatProgressBar: Boolean(document.querySelector('mat-progress-bar.engage-card-progress')),
    chainLabel: document.querySelector('.engage-chain-pill')?.textContent?.trim(),
    overflow: document.documentElement.scrollWidth > window.innerWidth,
  }));

  // Open Host Desktop Leaderboard -> verify ties, Your standing, Show all, Find me
  await page.click('#openRoomLeaderboardBtn');
  await page.waitForSelector('#roomLeaderboardHeading', { timeout: 5000 });
  await page.waitForTimeout(250);

  const hostLbBefore = await page.evaluate(() => ({
    bannerText: document.querySelector('.leaderboard-your-banner')?.textContent?.replace(/\s+/g, ' ').trim(),
    rowsBeforeShowAll: document.querySelectorAll('.leaderboard-row').length,
    showAllText: document.getElementById('leaderboardShowAllBtn')?.textContent?.trim(),
  }));

  await page.click('#leaderboardTab-overall');
  await page.waitForTimeout(150);
  await page.click('#leaderboardShowAllBtn');
  await page.waitForTimeout(150);
  await page.click('#leaderboardFindMeBtn');
  await page.waitForTimeout(200);

  const hostLbAfter = await page.evaluate(() => ({
    rowsAfterShowAll: document.querySelectorAll('.leaderboard-row').length,
    locatedCount: document.querySelectorAll('.is-located').length,
    tieBannerText: document.querySelector('.leaderboard-your-banner')?.textContent?.replace(/\s+/g, ' ').trim(),
    dialogWidth: Math.round(document.querySelector('mat-dialog-container').getBoundingClientRect().width),
    overflow: document.documentElement.scrollWidth > window.innerWidth,
  }));

  // Desktop leaderboard already verified visually in v2; proceed to close after checking metrics
  await page.click('#leaderboardCloseBtn');

  // ---- FLOW 2: PARTICIPANT MOBILE (390x844, non-host user u4) ----
  await installAuthAndRoutes({
    userId: 'u4',
    role: 'SPEAKER',
    hostId: 'u2',
    initialActivity: {
      id: 'act-quiz-p1',
      type: 'QUIZ_ROUND',
      authorId: 'u2',
      startedAt: Date.now() - 4000,
      endsAt: Date.now() + 26000,
      prompt: 'Which city sits across both Europe and Asia?',
      options: ['Athens', 'Istanbul', 'Cairo', 'Baku'],
      answerIndex: null,
      counts: [0, 2, 1, 0],
      quizChain: { currentNumber: 2, totalCount: 5, remainingCount: 3, categoryLabel: 'Capital cities' },
    },
    initialPoll: {
      id: 'poll-p1',
      question: 'Want another trivia round after this?',
      optionA: 'Yes, trivia!',
      optionB: 'Switch to Word clue',
      status: 'OPEN',
      countA: 3,
      countB: 1,
    },
    gamification: makePlayers(true, true),
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:3000/room/room-1', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#activityStatusBar', { timeout: 15000 });
  await page.waitForTimeout(350);

  const participantBeforeVote = await page.evaluate(() => {
    const options = Array.from(document.querySelectorAll('.truth-option.is-interactive'));
    const minOptionHeight = options.length
      ? Math.min(...options.map((el) => Math.round(el.getBoundingClientRect().height)))
      : 0;
    const pollTab = document.getElementById('mobileSwitchPollTab');
    return {
      activityCue: document.getElementById('activityStatusBar')?.textContent?.replace(/\s+/g, ' ').trim(),
      hasHostStudioBtn: Boolean(document.getElementById('openActivitiesStudioBtn')),
      minOptionHeight,
      pollTabHeight: pollTab ? Math.round(pollTab.getBoundingClientRect().height) : 0,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  // Tap Quiz option 1 (Istanbul)
  await page.locator('.truth-option.is-interactive').nth(1).click();
  await page.waitForTimeout(200);
  const participantAfterQuiz = await page.evaluate(() => ({
    activityPhase: document.getElementById('activityStatusBar')?.getAttribute('data-phase'),
    activityCue: document.getElementById('activityStatusBar')?.textContent?.replace(/\s+/g, ' ').trim(),
  }));

  await page.screenshot({ path: '.playwright-cli/v3-participant-mobile-active.png' });

  // Switch to Poll card on mobile & vote
  await page.click('#mobileSwitchPollTab');
  await page.waitForTimeout(150);
  const pollBeforeVote = await page.evaluate(() =>
    document.getElementById('pollStatusBar')?.textContent?.replace(/\s+/g, ' ').trim(),
  );
  await page.locator('.poll-choice-btn').first().click();
  await page.waitForTimeout(200);
  const pollAfterVote = await page.evaluate(() => ({
    phase: document.getElementById('pollStatusBar')?.getAttribute('data-phase'),
    text: document.getElementById('pollStatusBar')?.textContent?.replace(/\s+/g, ' ').trim(),
  }));

  // ---- FLOW 3: RTL MOBILE (390x844) Arabic Word Clue & RTL Leaderboard ----
  await installAuthAndRoutes({
    userId: 'u12',
    role: 'LISTENER',
    hostId: 'u2',
    initialActivity: {
      id: 'act-word-rtl',
      type: 'WORD_CHALLENGE',
      authorId: 'u2',
      startedAt: Date.now() - 3000,
      endsAt: Date.now() + 42000,
      prompt: 'مبنى تاريخي شهير على ضفاف النيل في القاهرة — Cairo landmark',
      wordMask: 'ا ل ق _ _ _',
      revealedLettersCount: 3,
    },
    initialPoll: null,
    gamification: makePlayers(true, true),
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:3000/room/room-1', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.engage-word-board', { timeout: 15000 });
  await page.evaluate(() => {
    document.documentElement.setAttribute('dir', 'rtl');
  });
  await page.waitForTimeout(250);

  const rtlMobileMetrics = await page.evaluate(() => {
    const wordBoard = document.querySelector('.engage-word-board');
    return {
      wordBoardDir: wordBoard?.getAttribute('dir'),
      wordTilesCount: document.querySelectorAll('.engage-word-tile').length,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  await page.screenshot({ path: '.playwright-cli/v3-rtl-mobile-word-clue.png' });

  // Open Leaderboard as ranked #12 (outside top 10!) on RTL Mobile and click Find me
  await page.click('#openRoomLeaderboardBtn');
  await page.waitForSelector('#roomLeaderboardHeading', { timeout: 5000 });
  await page.waitForTimeout(250);

  // Test RTL ArrowLeft keyboard navigation on tabs
  await page.focus('#leaderboardTab-overall');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(150);
  const rtlTabAfterArrowLeft = await page.evaluate(() =>
    document.querySelector('#leaderboardTab-quiz')?.getAttribute('aria-selected'),
  );
  // Switch back to overall and click Find me (#12!)
  await page.click('#leaderboardTab-overall');
  await page.waitForTimeout(150);
  await page.click('#leaderboardFindMeBtn');
  await page.waitForTimeout(250);

  const rtlLbMetrics = await page.evaluate(() => {
    const u12Row = document.querySelector('[data-user-id="u12"]');
    const content = document.getElementById('leaderboardTabPanel');
    return {
      bannerRank: document.querySelector('.leaderboard-your-rank')?.textContent?.trim(),
      u12Visible: Boolean(u12Row),
      u12Located: Boolean(u12Row?.classList.contains('is-located')),
      contentOverflow: content ? content.scrollWidth > content.clientWidth + 1 : false,
      docOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

  await page.screenshot({ path: '.playwright-cli/v3-rtl-mobile-leaderboard.png' });

  const nonMockConsoleErrors = consoleErrors.filter(
    (msg) => !msg.includes('19999') && !msg.includes('WebSocket connection'),
  );

  return {
    hostStudioMetrics,
    hostActiveCardMetrics,
    hostLbBefore,
    hostLbAfter,
    participantBeforeVote,
    participantAfterQuiz,
    pollBeforeVote,
    pollAfterVote,
    rtlMobileMetrics,
    rtlTabAfterArrowLeft,
    rtlLbMetrics,
    nonMockConsoleErrors,
    pageErrors,
    failedRequests,
  };
}
