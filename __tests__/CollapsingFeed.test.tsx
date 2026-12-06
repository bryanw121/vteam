import React from 'react'
import { RefreshControl, StyleSheet, Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'

import { CollapsingFeed } from '../components/events/CollapsingFeed'
import type { FeedHeaderHandle } from '../types'

/**
 * The Events header on phones slides up out of the feed when it hides. The tabs layout pads the top
 * by the safe area, and iOS draws outside a view unless told not to, so an unclipped feed left the
 * hidden day strip showing in the iPhone's status-bar band (Dec 5 2026, caught by the iPhone
 * simulator flow 05-collapsing-header). The feed's frame must clip.
 */
describe('CollapsingFeed', () => {
  it('clips the header it slides away, so it never shows above the feed', () => {
    const feedHeaderRef = { current: { inset: 0, reveal: null } as FeedHeaderHandle }
    render(
      <CollapsingFeed
        header={<Text>Header</Text>}
        feedHeaderRef={feedHeaderRef}
        sectionListRef={{ current: null }}
        refreshControl={<RefreshControl refreshing={false} />}
        bottomInset={0}
        listProps={{ sections: [], renderItem: () => null }}
      />,
    )
    const frame = StyleSheet.flatten(screen.getByTestId('events-collapsing-frame').props.style)
    expect(frame.overflow).toBe('hidden')
    // Shown at the top: screen readers reach it. (Fully away it is hidden from them: clipped, it
    // still has a frame in the status-bar band, where VoiceOver found the day strip.)
    expect(screen.getByTestId('events-collapsing-header').props.accessibilityElementsHidden).toBe(false)
  })
})
