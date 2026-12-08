import { useState } from 'react';
import { formatJson } from '../../lib/formatJson';

const editorClass =
    'w-full min-h-48 rounded-xl border border-border bg-background p-3 font-mono text-sm focus-visible:ring-2 focus-visible:ring-primary';
const buttonClass =
    'rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50';

export default function LocalJsonPanel() {
    const [input, setInput] = useState('');
    const [output, setOutput] = useState('');
    const [error, setError] = useState('');

    function transform(pretty) {
        setError('');
        try {
            setOutput(formatJson(input, pretty));
        } catch (problem) {
            setOutput('');
            setError(
                problem instanceof RangeError
                    ? problem.message
                    : 'Invalid JSON. Check for missing quotes or trailing commas.'
            );
        }
    }

    return (
        <section
            aria-labelledby="json-title"
            className="mx-auto w-full max-w-5xl overflow-auto p-6"
        >
            <h1 id="json-title" className="text-2xl font-semibold">
                JSON formatter
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
                Format or minify JSON in this tab. No uploads, AI calls, or saved input.
            </p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div>
                    <label htmlFor="local-json-input" className="mb-2 block text-sm font-medium">
                        JSON input
                    </label>
                    <textarea
                        id="local-json-input"
                        className={editorClass}
                        spellCheck={false}
                        value={input}
                        onChange={event => {
                            setInput(event.target.value);
                            setError('');
                            setOutput('');
                        }}
                    />
                </div>
                <div>
                    <label htmlFor="local-json-output" className="mb-2 block text-sm font-medium">
                        JSON output
                    </label>
                    <textarea
                        id="local-json-output"
                        className={editorClass}
                        spellCheck={false}
                        readOnly
                        value={output}
                    />
                </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={buttonClass} onClick={() => transform(true)}>
                    Format
                </button>
                <button type="button" className={buttonClass} onClick={() => transform(false)}>
                    Minify
                </button>
            </div>
            {error && (
                <p role="alert" className="mt-3 text-sm text-destructive">
                    {error}
                </p>
            )}
        </section>
    );
}
