async (page) => {
  const CLIENT_ID = 'YOUR_AUTH0_CLIENT_ID';
  const AUDIENCE = 'YOUR_AUTH0_AUDIENCE';
  const nowSec = Math.floor(Date.now() / 1000);
  const nowMs = Date.now();

  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (!url.includes('livekit') && !url.startsWith('ws')) {
      failedRequests.push(`${req.method()} ${url}: ${req.failure()?.errorText || 'failed'}`);
    }
  });

  await page.context().addCookies([
    {
      name: `auth0.${CLIENT_ID}.is.authenticated`,
      value: 'true',
      domain: 'localhost',
      path: '/',
    },
  ]);

  await page.addInitScript(({ clientId, audience, exp }) => {
    const userPayload = {
      sub: 'auth0|u1',
      name: 'Tariq',
      nickname: 'tariq',
      'https://sadafm.app/user_id': 'u1',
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
  }, { clientId: CLIENT_ID, audience: AUDIENCE, exp: nowSec });

  const participants = [
    { id: 'u1', displayName: 'Tariq', username: 'tariq', nativeLanguage: 'ar-EG', countryCode: 'EG' },
    { id: 'u2', displayName: 'Nadia', username: 'nadia', nativeLanguage: 'en-US', countryCode: 'US' },
    { id: 'u3', displayName: 'Maya', username: 'maya', nativeLanguage: 'fr-FR', countryCode: 'FR' },
    { id: 'u4', displayName: 'Sami', username: 'sami', nativeLanguage: 'es-ES', countryCode: 'ES' },
    { id: 'u5', displayName: 'Lina', username: 'lina', nativeLanguage: 'ja-JP', countryCode: 'JP' },
    { id: 'u6', displayName: 'Omar', username: 'omar', nativeLanguage: 'de-DE', countryCode: 'DE' },
  ];

  const baseGamification = {
    players: [
      {
        userId: 'u1', points: 45,
        quizPoints: 30, quizCorrectCount: 2, quizStreak: 2, quizBestStreak: 2,
        truthsPoints: 15, truthsSpottedCount: 1, truthsStreak: 1, truthsBluffWinsCount: 0,
        pollsVotedCount: 1, storyPoints: 14, storyLinesCount: 2, hotSeatTurnsCount: 1,
        wordPoints: 24, wordSolvesCount: 2, wordStreak: 2, wordBestStreak: 2, wordFastestSolveSec: 3.8,
      },
      {
        userId: 'u2', points: 45,
        quizPoints: 30, quizCorrectCount: 2, quizStreak: 1, quizBestStreak: 2,
        truthsPoints: 15, truthsSpottedCount: 1, truthsStreak: 1, truthsBluffWinsCount: 1,
        pollsVotedCount: 1, storyPoints: 18, storyLinesCount: 3, hotSeatTurnsCount: 1,
        wordPoints: 18, wordSolvesCount: 1, wordStreak: 1, wordBestStreak: 1, wordFastestSolveSec: 5.2,
      },
      {
        userId: 'u3', points: 30,
        quizPoints: 20, quizCorrectCount: 1, quizStreak: 1, quizBestStreak: 1,
        truthsPoints: 10, truthsSpottedCount: 0, truthsStreak: 0, truthsBluffWinsCount: 1,
        pollsVotedCount: 1, storyPoints: 8, storyLinesCount: 1, hotSeatTurnsCount: 0,
        wordPoints: 12, wordSolvesCount: 1, wordStreak: 1, wordBestStreak: 1, wordFastestSolveSec: 7.4,
      },
      {
        userId: 'u4', points: 20,
        quizPoints: 10, quizCorrectCount: 1, quizStreak: 0, quizBestStreak: 1,
        truthsPoints: 10, truthsSpottedCount: 1, truthsStreak: 1, truthsBluffWinsCount: 0,
        pollsVotedCount: 0, storyPoints: 5, storyLinesCount: 1, hotSeatTurnsCount: 0,
        wordPoints: 0, wordSolvesCount: 0, wordStreak: 0, wordBestStreak: 0, wordFastestSolveSec: null,
      },
      {
        userId: 'u5', points: 10,
        quizPoints: 10, quizCorrectCount: 1, quizStreak: 1, quizBestStreak: 1,
        truthsPoints: 0, truthsSpottedCount: 0, truthsStreak: 0, truthsBluffWinsCount: 0,
        pollsVotedCount: 0, storyPoints: 0, storyLinesCount: 0, hotSeatTurnsCount: 0,
        wordPoints: 8, wordSolvesCount: 1, wordStreak: 1, wordBestStreak: 1, wordFastestSolveSec: 11.0,
      },
      {
        userId: 'u6', points: 0,
        quizPoints: 0, quizCorrectCount: 0, quizStreak: 0, quizBestStreak: 0,
        truthsPoints: 0, truthsSpottedCount: 0, truthsStreak: 0, truthsBluffWinsCount: 0,
        pollsVotedCount: 0, storyPoints: 0, storyLinesCount: 0, hotSeatTurnsCount: 0,
        wordPoints: 0, wordSolvesCount: 0, wordStreak: 0, wordBestStreak: 0, wordFastestSolveSec: null,
      },
    ],
  };

  let revision = 1;
  let currentActivity = {
    id: 'act-quiz-1',
    type: 'QUIZ_ROUND',
    authorId: 'u1',
    startedAt: nowMs - 22000,
    endsAt: nowMs + 16000,
    prompt: 'Which strait separates Morocco from Spain?',
    options: ['Bering Strait', 'Strait of Gibraltar', 'Strait of Hormuz', 'English Channel'],
    answerIndex: 1,
    counts: [1, 3, 0, 1],
    quizChain: {
      currentNumber: 1,
      totalCount: 3,
      remainingCount: 2,
      categoryLabel: 'World Trivia',
    },
    roundSummary: {
      totalVotes: 5,
      correctCount: 3,
      wrongCount: 2,
      accuracyPercent: 60,
    },
    outcomes: [
      {
        userId: 'u1',
        activityId: 'act-quiz-1',
        type: 'QUIZ_ROUND',
        role: 'GUESSER',
        correct: true,
        bluffWin: false,
        points: 15,
        totalPoints: 45,
        basePoints: 10,
        streakBonus: 5,
        streak: 2,
        bestStreak: 2,
        totalVotes: 5,
        correctCount: 3,
        wrongCount: 2,
        accuracyPercent: 60,
        rank: 1,
      },
    ],
  };

  await page.route('https://YOUR_AUTH0_DOMAIN/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;

    if (path.endsWith('/v1/users/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'u1',
          username: 'tariq',
          displayName: 'Tariq',
          nativeLanguage: 'ar-EG',
          learningLanguages: [{ languageCode: 'en-US' }],
          countryCode: 'EG',
          bio: 'Host & trivia fan',
          socialStats: { followerCount: 12, followingCount: 8, followedByMe: false, followsMe: false },
        }),
      });
    }

    if (path.endsWith('/v1/users/batch')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(participants),
      });
    }

    if (/\/v1\/users\/[^/]+\/presence/.test(path)) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ live: false, roomId: null }),
      });
    }

    if (path.endsWith('/v1/engagement-gamification/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stats: baseGamification.players[0],
          unlockedBadges: ['QUIZ_STREAK_3', 'WORD_SPEED_DEMON'],
          recentEvents: [],
        }),
      });
    }

    if (path.endsWith('/v1/voice-rooms/room-1/participants/join')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          room: {
            id: 'room-1',
            title: 'Evening Language Cafe',
            topic: 'Travel stories & rapid trivia',
            hostId: 'u1',
            targetLanguage: 'en-US',
            nativeLanguage: 'ar-EG',
            maxStageSeats: 6,
            speakers: ['u1', 'u2', 'u3'],
            participantCount: 6,
            handRaiseCount: 0,
            host: { id: 'u1', displayName: 'Tariq', nativeLanguage: 'ar-EG', countryCode: 'EG' },
            speakerProfiles: participants.slice(0, 3),
          },
          mediaUrl: 'wss://127.0.0.1:19999/rtc',
          mediaToken: 'mock-lk-token',
          role: 'HOST',
          isModerator: true,
          canPublishAudio: true,
          isChatMuted: false,
          snapshot: {
            speakers: participants.slice(0, 3).map((p) => ({
              userId: p.id,
              displayName: p.displayName,
              nativeLanguage: p.nativeLanguage,
              isReconnecting: false,
            })),
            audienceCount: 3,
            audience: {
              audiencePreview: participants.slice(3).map((p) => ({
                userId: p.id,
                displayName: p.displayName,
                nativeLanguage: p.nativeLanguage,
                isReconnecting: false,
              })),
              hasMoreAudience: false,
              nextCursor: null,
            },
            handRaiseQueue: [],
            moderators: ['u1'],
            chat: {
              comments: [
                {
                  id: 'c1',
                  authorId: 'u2',
                  type: 'TEXT',
                  content: 'Strait of Gibraltar is also one of my favorite geography trivia picks!',
                  createdAt: new Date(nowMs - 40000).toISOString(),
                },
              ],
              topic: 'Travel stories & rapid trivia',
              muted: false,
              mutedUsers: [],
              reactions: [],
            },
            engagement: {
              revision,
              serverNow: Date.now(),
              activity: currentActivity,
              poll: null,
              myPollVote: null,
              myGuess: 1,
              microMicEnabled: true,
              gamification: baseGamification,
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
      if (body.type === 'WORD_CHALLENGE') {
        currentActivity = {
          id: `act-word-${revision}`,
          type: 'WORD_CHALLENGE',
          authorId: 'u2',
          startedAt: t,
          endsAt: t + 45000,
          prompt: body.prompt || 'A cozy neighborhood spot where locals meet over espresso',
          wordMask: 'c _ _ _ _',
          revealedLettersCount: 1,
          canRevealWordHint: true,
          wordGuesses: [
            { id: 'wg-1', userId: 'u3', author: 'Maya', text: 'cafe', result: 'solved', rank: 1, points: 14, elapsedSeconds: 4.1, createdAt: t - 4000 },
            { id: 'wg-2', userId: 'u4', author: 'Sami', text: 'corner', result: 'miss', createdAt: t - 2000 },
          ],
          wordChain: body.wordChain
            ? { currentNumber: 1, totalCount: body.wordChain.items.length, remainingCount: body.wordChain.items.length - 1, categoryLabel: body.wordChain.categoryLabel }
            : null,
        };
      } else if (body.type === 'FINISH_SENTENCE') {
        currentActivity = {
          id: `act-story-${revision}`,
          type: 'FINISH_SENTENCE',
          authorId: 'u1',
          startedAt: t,
          endsAt: t + 60000,
          prompt: body.prompt || 'At midnight the train stopped unexpectedly, and the conductor whispered…',
          speakerUserId: 'u1',
          storyLines: [
            { id: 'sl-1', userId: 'u2', author: 'Nadia', text: '“Look out the left window before the mist clears.”', points: 6, usedTwist: false, createdAt: t - 5000 },
          ],
          storySummary: {
            lineCount: 1,
            targetBeats: 5,
            progressPercent: 20,
            goalReached: false,
            contributorCount: 1,
            totalPoints: 6,
            contributors: [{ userId: 'u2', lineCount: 1, twistCount: 0, points: 6 }],
          },
        };
      } else if (body.type === 'HOT_SEAT') {
        currentActivity = {
          id: `act-hot-${revision}`,
          type: 'HOT_SEAT',
          authorId: 'u1',
          startedAt: t,
          endsAt: t + 30000,
          prompt: body.prompt || 'Describe your most memorable unplanned trip in 3 sentences.',
          speakerUserId: 'u2',
          turn: 1,
        };
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          revision,
          serverNow: t,
          activity: currentActivity,
          gamification: baseGamification,
        }),
      });
    }

    if (path.endsWith('/v1/voice-rooms/room-1/activity/quiz-chain/next') && req.method() === 'POST') {
      revision += 1;
      const t = Date.now();
      currentActivity = {
        id: 'act-quiz-2',
        type: 'QUIZ_ROUND',
        authorId: 'u1',
        startedAt: t,
        endsAt: t + 25000,
        prompt: 'Which city sits across two continents, Europe and Asia?',
        options: ['Athens', 'Istanbul', 'Cairo', 'Baku'],
        answerIndex: null,
        counts: [0, 0, 0, 0],
        quizChain: {
          currentNumber: 2,
          totalCount: 3,
          remainingCount: 1,
          categoryLabel: 'World Trivia',
        },
      };
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          revision,
          serverNow: t,
          activity: currentActivity,
          gamification: baseGamification,
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(path.includes('notifications') ? { items: [], unreadCount: 0 } : {}),
    });
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://localhost:3000/room/room-1', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openRoomLeaderboardBtn', { timeout: 15000 });
  await page.waitForTimeout(450);

  const desktopQuizChecks = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth;
    const nextBtn = document.getElementById('nextChainQuizBtn');
    const lbBtn = document.getElementById('openRoomLeaderboardBtn');
    const text = document.body.innerText;
    const hasEmoji = /\p{Extended_Pictographic}/u.test(
      document.querySelector('app-room-engagement-panel')?.innerText || '',
    );
    return {
      url: location.pathname,
      docOverflow,
      nextBtnText: nextBtn?.textContent?.trim() || null,
      nextBtnDisabled: nextBtn ? nextBtn.disabled : null,
      lbBtnText: lbBtn?.textContent?.trim() || null,
      hasEmojiInEngagement: hasEmoji,
      hasQuestionText: text.includes('Strait of Gibraltar'),
    };
  });

  await page.screenshot({ path: '.playwright-cli/r1-desktop-quiz.png' });

  await page.click('#openRoomLeaderboardBtn');
  await page.waitForSelector('#roomLeaderboardHeading', { timeout: 5000 });
  await page.waitForTimeout(300);

  const lbOverallChecks = await page.evaluate(() => {
    const heading = document.getElementById('roomLeaderboardHeading')?.textContent?.trim();
    const podiumCards = Array.from(document.querySelectorAll('.leaderboard-podium-player')).map((el) => ({
      aria: el.getAttribute('aria-label'),
      rect: el.getBoundingClientRect().toJSON(),
    }));
    const rows = Array.from(document.querySelectorAll('.leaderboard-row')).map((el) =>
      el.textContent?.replace(/\s+/g, ' ').trim(),
    );
    const awards = Array.from(document.querySelectorAll('.leaderboard-award-card')).map((el) =>
      el.textContent?.replace(/\s+/g, ' ').trim(),
    );
    // Check pairwise overlap of podium cards
    let overlapCount = 0;
    for (let i = 0; i < podiumCards.length; i++) {
      for (let j = i + 1; j < podiumCards.length; j++) {
        const a = podiumCards[i].rect;
        const b = podiumCards[j].rect;
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) {
          overlapCount++;
        }
      }
    }
    return { heading, podiumCards: podiumCards.map((c) => c.aria), overlapCount, rows, awards };
  });

  await page.screenshot({ path: '.playwright-cli/r1-desktop-leaderboard.png' });

  const tabResults = {};
  for (const tabId of ['quiz', 'word', 'truths', 'story', 'overall']) {
    await page.click(`#leaderboardTab-${tabId}`);
    await page.waitForTimeout(120);
    tabResults[tabId] = await page.evaluate((id) => {
      const btn = document.getElementById(`leaderboardTab-${id}`);
      const status = document.querySelector('.leaderboard-status')?.textContent?.trim();
      const podium = Array.from(document.querySelectorAll('.leaderboard-podium-player')).map((el) =>
        el.getAttribute('aria-label'),
      );
      return { selected: btn?.getAttribute('aria-selected'), status, podiumCount: podium.length };
    }, tabId);
  }

  await page.click('#leaderboardCloseBtn');
  await page.waitForTimeout(250);

  // Switch to Mobile 390x844
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);

  // Launch Word Clue via UI click in Studio
  await page.click('#openActivitiesStudioBtn');
  await page.waitForSelector('#engagementStudioTitle', { timeout: 5000 });
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /Word clue/i }).first().click();
  await page.waitForTimeout(300);
  const studioInfo = await page.evaluate(() => {
    const btn = document.getElementById('launchEngagementBtn');
    const dialogText = document.querySelector('mat-dialog-container')?.textContent?.replace(/\s+/g, ' ').trim();
    return {
      label: btn?.textContent?.trim() || null,
      disabled: btn ? btn.disabled : null,
      dialogPreview: dialogText?.slice(0, 260) || null,
    };
  });
  if (studioInfo.disabled) {
    throw new Error('Studio launch btn disabled: ' + JSON.stringify(studioInfo));
  }
  await page.click('#launchEngagementBtn');
  await page.waitForTimeout(500);
  const afterLaunchInfo = await page.evaluate(() => ({
    studioStillOpen: !!document.getElementById('engagementStudioTitle'),
    panelText: document.querySelector('app-room-engagement-panel')?.textContent?.replace(/\s+/g, ' ').trim(),
    hasWordInput: !!document.getElementById('wordGuessInput'),
  }));
  if (!afterLaunchInfo.hasWordInput) {
    throw new Error('Word input missing after launch: ' + JSON.stringify({ studioInfo, afterLaunchInfo }));
  }

  const mobileWordChecks = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth;
    const panel = document.querySelector('app-room-engagement-panel');
    const panelOverflow = panel ? panel.scrollWidth > panel.clientWidth + 1 : false;
    const guessBtnRect = document.getElementById('submitWordGuessBtn')?.getBoundingClientRect();
    const tilesCount = document.querySelectorAll('.engage-word-tile').length;
    const solversText = document.querySelector('.engage-word-podium')?.textContent?.replace(/\s+/g, ' ').trim();
    return {
      docOverflow,
      panelOverflow,
      tilesCount,
      solversText,
      guessBtnHeight: guessBtnRect ? Math.round(guessBtnRect.height) : null,
    };
  });

  await page.screenshot({ path: '.playwright-cli/r1-mobile-word.png' });

  // Open Mobile Leaderboard
  await page.click('#openRoomLeaderboardBtn');
  await page.waitForSelector('#roomLeaderboardHeading', { timeout: 5000 });
  await page.waitForTimeout(300);

  const mobileLbChecks = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth;
    const contentEl = document.getElementById('leaderboardTabPanel');
    const contentOverflow = contentEl ? contentEl.scrollWidth > contentEl.clientWidth + 1 : false;
    const tabHeights = Array.from(document.querySelectorAll('.leaderboard-tab')).map((el) =>
      Math.round(el.getBoundingClientRect().height),
    );
    const podiumRects = Array.from(document.querySelectorAll('.leaderboard-podium-player')).map((el) =>
      el.getBoundingClientRect().toJSON(),
    );
    let overlapCount = 0;
    for (let i = 0; i < podiumRects.length; i++) {
      for (let j = i + 1; j < podiumRects.length; j++) {
        const a = podiumRects[i];
        const b = podiumRects[j];
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) {
          overlapCount++;
        }
      }
    }
    return {
      docOverflow,
      contentOverflow,
      minTabHeight: Math.min(...tabHeights),
      podiumOverlapCount: overlapCount,
    };
  });

  await page.screenshot({ path: '.playwright-cli/r1-mobile-leaderboard.png' });

  return {
    desktopQuizChecks,
    lbOverallChecks,
    tabResults,
    mobileWordChecks,
    mobileLbChecks,
    consoleErrors,
    failedRequests,
  };
}
