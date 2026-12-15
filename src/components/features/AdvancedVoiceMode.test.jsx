import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdvancedVoiceMode, { cleanResponseText } from './AdvancedVoiceMode';

describe('AdvancedVoiceMode', () => {
    it('stays unmounted while closed and opens on an empty session', () => {
        const onClose = vi.fn();
        const { rerender } = render(<AdvancedVoiceMode isOpen={false} onClose={onClose} />);

        expect(screen.queryByText('Gemini Live Voice')).toBeNull();

        rerender(<AdvancedVoiceMode isOpen onClose={onClose} />);

        expect(screen.getByText('Gemini Live Voice')).toBeTruthy();
        expect(screen.getByText(/Tap the orb below to begin/)).toBeTruthy();
    });

    it('clears the session again when the panel is reopened', () => {
        const onClose = vi.fn();
        const { rerender } = render(<AdvancedVoiceMode isOpen onClose={onClose} />);

        rerender(<AdvancedVoiceMode isOpen={false} onClose={onClose} />);
        expect(screen.queryByText('Gemini Live Voice')).toBeNull();

        rerender(<AdvancedVoiceMode isOpen onClose={onClose} />);
        expect(screen.getByText(/Tap the orb below to begin/)).toBeTruthy();
        expect(screen.queryByText('user message')).toBeNull();
    });
});

describe('cleanResponseText', () => {
    it('keeps a reply that only says "let me know"', () => {
        expect(cleanResponseText('Sure! Let me know if you need anything else.')).toBe(
            'Sure! Let me know if you need anything else.'
        );
    });

    it('still drops model thinking and extracts the quoted answer', () => {
        expect(cleanResponseText('Let me craft a friendly reply.')).toBe('');
        expect(
            cleanResponseText('I\'ve settled on a response: "I\'m doing great, thanks for asking!"')
        ).toBe("I'm doing great, thanks for asking!");
    });
});
