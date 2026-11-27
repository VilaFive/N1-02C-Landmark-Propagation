import type {Profile} from "./types.js";
const range=(start:number,count:number):readonly number[]=>Object.freeze(Array.from({length:count},(_,i)=>start+i));
export const VF50_GROUPS = Object.freeze({
 longmaytrai:range(0,5),longmayphai:range(5,5),songmui:range(10,4),
 mattrai:range(14,8),matphai:range(22,8),moingoai:range(30,12),moitrong:range(42,8)
});
export const PROFILE_IDS:Readonly<Record<Profile,readonly number[]>>=Object.freeze({
 vf50:range(0,50),humanpose17:range(1,17),wflw98:range(0,98),coco17:range(0,17)
});
export const VF50_VISIBLE_THRESHOLD=Object.freeze({longmaytrai:3,longmayphai:3,songmui:2,mattrai:4,matphai:4,moingoai:6,moitrong:4});
export const HUMANPOSE17_NAMES=Object.freeze(["nose","right_eye","left_eye","right_ear","left_ear","right_shoulder","left_shoulder","right_elbow","left_elbow","right_wrist","left_wrist","right_hip","left_hip","right_knee","left_knee","right_ankle","left_ankle"]);
export const COCO17_NAMES=Object.freeze(["nose","left_eye","right_eye","left_ear","right_ear","left_shoulder","right_shoulder","left_elbow","right_elbow","left_wrist","right_wrist","left_hip","right_hip","left_knee","right_knee","left_ankle","right_ankle"]);
