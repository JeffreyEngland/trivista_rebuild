export const MOCK_EMPLOYEE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<fmresultset>
  <error code="0"/>
  <resultset count="1" fetch-size="1">
    <record>
      <field name="gSearch">
        <data>Alex,Rivera,arivera,1234,Level_4,101
Jordan,Hale,jhale,2468,Level_1,102
Sam,Nguyen,snguyen,1357,Level_3,103</data>
      </field>
    </record>
  </resultset>
</fmresultset>`;

export const MOCK_SHIFTS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<fmresultset>
  <error code="0"/>
  <resultset count="1" fetch-size="1">
    <record>
      <field name="gSearch">
        <data>101,12/24/2026,10:00 AM,6:00 PM,1:00 PM,1:30 PM,Day,Himalaya,,Alex Rivera,Attractions
102,12/24/2026,9:00 AM,5:00 PM,12:00 PM,12:30 PM,Day,Counter,,Jordan Hale,Managers
103,12/24/2026,12:00 PM,8:00 PM,4:00 PM,4:30 PM,Night,Games Room/Redemption,,Sam Nguyen,Attractions</data>
      </field>
    </record>
  </resultset>
</fmresultset>`;

export const MOCK_RIDES_XML = `<?xml version="1.0" encoding="UTF-8"?>
<fmresultset>
  <error code="0"/>
  <resultset count="1" fetch-size="1">
    <record>
      <field name="result">
        <data>1,Himalaya,Ride,20,101,1
2,Bumper Cars,Ride,15,102,1
3,Skee-Ball,Arcade,5,201,1
4,Air Hockey,Arcade,8,202,1</data>
      </field>
    </record>
  </resultset>
</fmresultset>`;

export function mockRideRulesXml(gameId: string): string {
  const rules: Record<string, string> = {
    "1": "Must be 48 inches tall|0\nKeep hands inside the ride|1",
    "2": "Must be 42 inches tall to drive|0\nSeatbelts required|1",
    "3": "One player per lane|0",
    "4": "Two players maximum|0",
  };
  return `<?xml version="1.0" encoding="UTF-8"?>
<fmresultset>
  <error code="0"/>
  <resultset count="1" fetch-size="1">
    <record>
      <field name="result">
        <data>${rules[gameId] ?? "Follow attendant instructions|0"}</data>
      </field>
    </record>
  </resultset>
</fmresultset>`;
}
