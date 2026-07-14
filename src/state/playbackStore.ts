import { create } from 'zustand'
import type { PlaybackState } from '../presentation/engine'

export type ScreenBlank = 'none' | 'black' | 'white'

interface PlaybackUiState {
  playback: PlaybackState
  screen: ScreenBlank
  overviewOpen: boolean
  setPlayback(playback: PlaybackState): void
  setScreen(screen: ScreenBlank): void
  toggleScreen(screen: Exclude<ScreenBlank, 'none'>): void
  setOverviewOpen(open: boolean): void
}

const initialPlayback: PlaybackState = {
  isPresenting: false,
  currentSlideIndex: -1,
  currentStepIndex: 0,
  totalSteps: 0,
  slideCount: 0,
  isAnimating: false,
  isSlideComplete: false,
  hasPendingTimer: false,
}

/** Mirrors engine playback state (plus overlay-only state) for React consumption. */
export const usePlaybackStore = create<PlaybackUiState>()((set, get) => ({
  playback: initialPlayback,
  screen: 'none',
  overviewOpen: false,
  setPlayback: (playback) => set({ playback }),
  setScreen: (screen) => set({ screen }),
  toggleScreen: (screen) => set({ screen: get().screen === screen ? 'none' : screen }),
  setOverviewOpen: (overviewOpen) => set({ overviewOpen }),
}))
