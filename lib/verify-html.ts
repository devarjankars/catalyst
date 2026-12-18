export function hasUnsafeHtml(html: string): boolean {
    const patterns = [
        /<script\b/i,
        /<(?:iframe|object|embed|base)\b/i,
        /\bon[\w-]+\s*=\s*(?:['"][^'"]*['"]|[^\s>]+)/i,
        /(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/i,
        /\bsrcdoc\s*=/i,
    ];
    return patterns.some(pattern => pattern.test(html));
}

export function verifyHtml(html: string): boolean {
    if (!html || typeof html !== 'string') return false;

    if (hasUnsafeHtml(html)) return false;

    // Table Format Check: Ensure it's a valid table-based layout
    // Minimal requirement: contains <table>, <tr>, and <td> tags
    const hasTable = /<table\b[^>]*>/i.test(html);
    const hasTr = /<tr\b[^>]*>/i.test(html);
    const hasTd = /<td\b[^>]*>/i.test(html);

    if (!hasTable || !hasTr || !hasTd) {
        return false;
    }

    // 3. General HTML Sanity: Ensure it contains tags and not just plain text
    if (!/<[a-z][\s\S]*>/i.test(html)) {
        return false;
    }

    return true;
}