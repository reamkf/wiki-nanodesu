"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function useStoredState<T>(key: string, initial: () => T) {
	const [fallback] = useState(initial);
	const [value, setValue] = useState<T>(() => {
		if (typeof window === "undefined") return fallback;
		try {
			const saved = localStorage.getItem(key);
			if (saved === null) return fallback;
			const parsed = JSON.parse(saved);
			return fallback instanceof Set ? new Set(parsed) : parsed;
		} catch (error) {
			console.info(`Error retrieving state for ${key}:`, error);
			return fallback;
		}
	});
	const previous = useRef(value);
	useEffect(() => {
		if (previous.current === value) return;
		previous.current = value;
		try {
			localStorage.setItem(key, JSON.stringify(value instanceof Set ? [...value] : value));
		} catch (error) {
			console.info(`Error storing state for ${key}:`, error);
		}
	}, [key, value]);

	// 保存値と初期値が同じなら、ハイドレーション後の再描画も不要。
	const current = useSyncExternalStore(
		subscribe,
		() => value,
		() => fallback,
	);
	return [current, setValue] as const;
}
