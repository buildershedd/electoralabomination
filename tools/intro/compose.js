// what every film shares: the running order, and a way to draw one scene
import { S, SKIN } from "./scenes.js";
export { S, SKIN };
export const ORDER = [["hook", 0, 3], ["real", 3, 6], ["twist", 9, 3], ["turnout", 12, 6], ["lines", 18, 4.5], ["pr", 22.5, 4.5], ["rank", 27, 4.5], ["size", 31.5, 6], ["uk", 37.5, 4.5], ["six", 42, 4.5], ["deal", 46.5, 6], ["primary", 52.5, 4.5], ["world", 57, 4.5], ["weekly", 61.5, 6], ["daily", 67.5, 3], ["night", 70.5, 7.5], ["peak", 78, 6], ["end", 84.75, 5.25]].map(([id, t, d]) => ({ id, t, d }));
