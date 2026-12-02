// 韓国語（2026-12-02）。日本語の文から訳す。現場監督・運転手はため口、説明は한다체。
;(function () {
  const D = window.JT_DATA
  D.T.ko = {
    badge: '하루만 직업 체험 #2', logo: '교통 <b>유도</b>', start: '출근한다', how: '게임 방법', back: '돌아가기',
    bossName: '현장 감독', lead: '한쪽씩 통행하는 현장이야. 깃발만 흔들면 되니까 쉬워.<br>반대쪽에서 오는 중에 보내면 안 돼.',
    howT: '게임 방법',
    how1: '<b>깃발을 탭</b>하면 ‘정지’와 ‘진행’이 바뀐다',
    how2: '<b>반대편에서 차가 오는 동안 보내면</b> 공사 중인 1차선에서 정면충돌할 뻔한다',
    how3: '너무 오래 기다리게 하면 경적과 항의. <b>할머니는 탭</b>해서 길 안내',
    flagStop: '정지', flagGo: '진행', flagStopS: '정지 중', flagGoS: '진행 중',
    tut1: '반대편 차가 지나가면 깃발을 탭', tut1PC: '반대편 차가 지나가면 깃발을 탭 (스페이스)',
    tut2: '너무 많이 보내면 저쪽이 막힌다. 다시 깃발로 정지', tut3: '반대편에서 오는 중에는 보내지 않는다',
    queueN: '+{N}대',
    partnerGo: '가세요~', partnerFull: '여기 {N}대 쌓였어요!', partnerSleep: 'Zzz…', partnerWake: '앗, 죄송해요!',
    wait: ['아직이야?', '빨리 좀', '너무 길지 않아?', '어이~'], honk: ['빵', '빵빵', '빠앙~'],
    angry: ['민원 넣을 거야', '너 회사 어디야', '몇 분을 기다리게 하는 거야'],
    truckWait: '급하다고!', truckGo: '그냥 간다!', truckHonk: '빠아아앙',
    bikeBell: '따르릉', bikeSay: ['난 상관없어~', '자전거라서~', '죄송~'],
    crash: '아찔!!', crashA: ['위험하잖아!!', '어딜 보고 흔드는 거야!', '죽일 셈이야!'], crashB: ['내가 할 소리야!', '왜 오는 거야!', '어, 어, 어?'],
    bikeNear: '으악', squeeze: '드르륵…', cone: '콘이!',
    grannyAsk: ['역이 어느 쪽이었더라?', '우체국이 어디지?', '마트는 어느 쪽?', '여기 무슨 공사야?'], grannyTap: '탭해서 대답',
    grannyThanks: '고마워라. 사탕 줄게', grannyMad: '요즘 젊은것들은…',
    bossCrash: ['어이 신입!!', '뭐 하는 거야!', '시말서야!'], bossOut: '이제 집에 가도 돼', bossLunch: '도시락 먹고 있었는데!', bossEnd: '수고했어, 퇴근해도 돼',
    lunch: '점심시간인데 교대할 사람이 없으니까 계속해', busy: '저녁엔 붐벼',
    job: '교통 유도', perCar: '유도 수당', perCarN: '{N}대', candy: '사탕 (현물)', candyN: '{N}개',
    dCrash: '충돌 모면', dCrashN: '{N}회', dBike: '자전거 아찔', dBikeN: '{N}회', dHonk: '민원(운전자)', dHonkN: '{N}건', dGranny: '민원(할머니)', dGrannyN: '{N}건', dCone: '콘 파손', dConeN: '{N}개',
    again: '한 번 더', toTitle: '타이틀', save: '명세서 저장', xPost: '게시',
    more: '다른 바보 게임도 하기', moreS: '다른 바보 게임', moreT: '다른 바보 게임', close: '닫기',
    share: '교통 유도로 하루만 알바했다. 오늘의 실수령액 ¥{Y}. {C} #OneDayJob #sillygame',
    footer: 'tom3games.github.io/job-traffic',
  }
  const RK = [['출입 금지', '내일부터 오지 마. 깃발은 두고 가'], ['연수 필요', '깃발은 흔들기만 하면 되는 게 아니야'], ['견습', '뭐, 죽은 사람은 없으니까'], ['합격', '내일도 올 수 있어? 사람이 없어'], ['달인', '깃발 솜씨가 신급이야. 우리 정직원 안 할래?']]
  D.RANKS.forEach((r, i) => { r.st.ko = RK[i][0]; r.cmt.ko = RK[i][1] })
  D.OUT_RANK.st.ko = '조퇴'; D.OUT_RANK.cmt.ko = '세 번은 안 돼. 이제 집에 가도 돼'
  const OT = [['밀실 방귀 선수권', '엘리베이터에서 들키지 않고 방귀를 뀌어라'], ['봉지 담기 장인', '달걀은 아래에 두면 깨진다. 뒤의 손님은 “아직이야?”'], ['하루만 직업 체험 이자카야 홀', '왜인지 외발자전거로 생맥주잔을 나른다'], ['방귀 마피아', '고타쓰에서 몰래 방귀. 지목당하지 않으면 승리']]
  D.others.forEach((g, i) => { g.ko = OT[i][0]; g.de_ko = OT[i][1] })
})()
