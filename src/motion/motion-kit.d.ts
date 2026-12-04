export type MotionController = { scan(scope?: ParentNode): void; navigate<T>(fn:()=>T): T | ViewTransition; setFocus(on:boolean,scope?:Element|null): void; destroy(): void };
export function initMotion(options?: { root?: Document | Element; failSafeMs?: number }): MotionController;
