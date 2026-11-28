import type {Profile} from "./types.js";
const range=(start:number,count:number):readonly number[]=>Object.freeze(Array.from({length:count},(_,i)=>start+i));
export const VF50_GROUPS=Object.freeze({
 longmaytrai:range(0,5),longmayphai:range(5,5),songmui:range(10,4),
 mattrai:range(14,8),matphai:range(22,8),moingoai:range(30,12),moitrong:range(42,8)
});
export const PROFILE_IDS:Readonly<Record<Profile,readonly number[]>>=Object.freeze({vf50:range(0,50),wflw98:range(0,98)});
