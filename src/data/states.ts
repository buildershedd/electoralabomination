export type StateInfo = {
  abbr: string;
  name: string;
  districts: number;
  col: number;
  row: number;
  pvi: number;
  /**
   * If true, this entry only participates in Presidential elections (e.g. DC,
   * which has 3 electoral votes per the 23rd Amendment but no House
   * representation and no Senators). Defaults to false (full state).
   */
  presidentialOnly?: boolean;
  /**
   * If true, this entry only appears when Expanded US mode is active.
   * Used for the 20 non-US entities (Canadian provinces, territories, etc.).
   */
  expandedOnly?: boolean;
};

export const STATES: StateInfo[] = [
  { abbr: "AK", name: "Alaska",         districts: 1,  col: 0,  row: 0, pvi: -8 },
  { abbr: "ME", name: "Maine",          districts: 2,  col: 10, row: 0, pvi: 2 },
  { abbr: "VT", name: "Vermont",        districts: 1,  col: 9,  row: 1, pvi: 16 },
  { abbr: "NH", name: "New Hampshire",  districts: 2,  col: 10, row: 1, pvi: 1 },
  { abbr: "WA", name: "Washington",     districts: 10, col: 1,  row: 1, pvi: 8 },
  { abbr: "MT", name: "Montana",        districts: 2,  col: 2,  row: 1, pvi: -11 },
  { abbr: "ND", name: "North Dakota",   districts: 1,  col: 3,  row: 1, pvi: -20 },
  { abbr: "MN", name: "Minnesota",      districts: 8,  col: 4,  row: 1, pvi: 1 },
  { abbr: "WI", name: "Wisconsin",      districts: 8,  col: 5,  row: 1, pvi: -2 },
  { abbr: "MI", name: "Michigan",       districts: 13, col: 6,  row: 1, pvi: -1 },
  { abbr: "NY", name: "New York",       districts: 26, col: 8,  row: 1, pvi: 10 },
  { abbr: "MA", name: "Massachusetts",  districts: 9,  col: 11, row: 1, pvi: 15 },
  { abbr: "OR", name: "Oregon",         districts: 6,  col: 1,  row: 2, pvi: 6 },
  { abbr: "ID", name: "Idaho",          districts: 2,  col: 2,  row: 2, pvi: -18 },
  { abbr: "WY", name: "Wyoming",        districts: 1,  col: 3,  row: 2, pvi: -25 },
  { abbr: "SD", name: "South Dakota",   districts: 1,  col: 4,  row: 2, pvi: -16 },
  { abbr: "IA", name: "Iowa",           districts: 4,  col: 5,  row: 2, pvi: -6 },
  { abbr: "IL", name: "Illinois",       districts: 17, col: 6,  row: 2, pvi: 7 },
  { abbr: "IN", name: "Indiana",        districts: 9,  col: 7,  row: 2, pvi: -11 },
  { abbr: "OH", name: "Ohio",           districts: 15, col: 8,  row: 2, pvi: -6 },
  { abbr: "PA", name: "Pennsylvania",   districts: 17, col: 9,  row: 2, pvi: -2 },
  { abbr: "NJ", name: "New Jersey",     districts: 12, col: 10, row: 2, pvi: 6 },
  { abbr: "CT", name: "Connecticut",    districts: 5,  col: 11, row: 2, pvi: 7 },
  { abbr: "CA", name: "California",     districts: 52, col: 1,  row: 3, pvi: 13 },
  { abbr: "NV", name: "Nevada",         districts: 4,  col: 2,  row: 3, pvi: 1 },
  { abbr: "UT", name: "Utah",           districts: 4,  col: 3,  row: 3, pvi: -12 },
  { abbr: "CO", name: "Colorado",       districts: 8,  col: 4,  row: 3, pvi: 4 },
  { abbr: "NE", name: "Nebraska",       districts: 3,  col: 5,  row: 3, pvi: -13 },
  { abbr: "MO", name: "Missouri",       districts: 8,  col: 6,  row: 3, pvi: -10 },
  { abbr: "KY", name: "Kentucky",       districts: 6,  col: 7,  row: 3, pvi: -16 },
  { abbr: "WV", name: "West Virginia",  districts: 2,  col: 8,  row: 3, pvi: -22 },
  { abbr: "VA", name: "Virginia",       districts: 11, col: 9,  row: 3, pvi: 3 },
  { abbr: "MD", name: "Maryland",       districts: 8,  col: 10, row: 3, pvi: 14 },
  { abbr: "DE", name: "Delaware",       districts: 1,  col: 11, row: 3, pvi: 7 },
  { abbr: "AZ", name: "Arizona",        districts: 9,  col: 2,  row: 4, pvi: -2 },
  { abbr: "NM", name: "New Mexico",     districts: 3,  col: 3,  row: 4, pvi: 3 },
  { abbr: "KS", name: "Kansas",         districts: 4,  col: 4,  row: 4, pvi: -10 },
  { abbr: "AR", name: "Arkansas",       districts: 4,  col: 5,  row: 4, pvi: -16 },
  { abbr: "TN", name: "Tennessee",      districts: 9,  col: 6,  row: 4, pvi: -14 },
  { abbr: "NC", name: "North Carolina", districts: 14, col: 8,  row: 4, pvi: -3 },
  { abbr: "SC", name: "South Carolina", districts: 7,  col: 9,  row: 4, pvi: -8 },
  { abbr: "OK", name: "Oklahoma",       districts: 5,  col: 4,  row: 5, pvi: -20 },
  { abbr: "LA", name: "Louisiana",      districts: 6,  col: 5,  row: 5, pvi: -12 },
  { abbr: "MS", name: "Mississippi",    districts: 4,  col: 6,  row: 5, pvi: -11 },
  { abbr: "AL", name: "Alabama",        districts: 7,  col: 7,  row: 5, pvi: -15 },
  { abbr: "GA", name: "Georgia",        districts: 14, col: 8,  row: 5, pvi: -3 },
  { abbr: "HI", name: "Hawaii",         districts: 2,  col: 0,  row: 6, pvi: 14 },
  { abbr: "TX", name: "Texas",          districts: 38, col: 4,  row: 6, pvi: -5 },
  { abbr: "FL", name: "Florida",        districts: 28, col: 9,  row: 6, pvi: -3 },
  { abbr: "RI", name: "Rhode Island",   districts: 2,  col: 11, row: 0, pvi: 8 },
  // 23rd Amendment: DC gets the same number of electoral votes as the
  // smallest state (currently 3). No House voting representation, no Senators.
  { abbr: "DC", name: "District of Columbia", districts: 0, col: 9, row: 5, pvi: 43, presidentialOnly: true },
];
