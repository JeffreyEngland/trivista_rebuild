export function mockCardDetails(cardMarking: string) {
  const privileges = cardMarking.startsWith("0000")
    ? []
    : [
        { category: "Rides", remaining: 2, starts: "2026-12-24 10:00", expires: "2027-12-24 22:00" },
        { category: "Arcade", remaining: 4, starts: "2026-12-24 10:00", expires: "2027-12-24 22:00" },
      ];
  return {
    status: "success",
    card_marking: cardMarking,
    cash: "12.50",
    bonus: "3.00",
    tickets: "140",
    time_play: "0",
    play_privileges: privileges,
  };
}

export function mockCardHistory(cardMarking: string, pageRecords: number) {
  const records = [
    { date: "2026-12-24 13:02", description: "Himalaya", amount: "-20 credits", card_marking: cardMarking },
    { date: "2026-12-24 12:41", description: "Skee-Ball", amount: "-5 credits", card_marking: cardMarking },
    { date: "2026-12-23 18:10", description: "Add value", amount: "+$20.00", card_marking: cardMarking },
    { date: "2026-12-23 17:55", description: "Bumper Cars", amount: "-15 credits", card_marking: cardMarking },
  ];
  return {
    status: "SUCCESS",
    card_marking: cardMarking,
    page_records: pageRecords,
    history: records.slice(0, pageRecords),
  };
}
