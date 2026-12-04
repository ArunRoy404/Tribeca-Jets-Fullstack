import { create } from "zustand";

export const useAssistantStore = create((set) => ({
  message: "",
  setMessage: (message) => set({ message }),
  turns: [],
  appendTurn: (turn) => set((state) => ({ turns: [...state.turns, turn] })),
  updateTurn: (id, patch) => set((state) => ({ turns: state.turns.map((turn) => turn.id === id ? { ...turn, ...patch } : turn) })),
  clearTurns: () => set({ turns: [], message: "" }),
}));
