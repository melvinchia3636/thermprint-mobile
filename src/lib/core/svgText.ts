/**
 * Wrap a string as SVG text content.
 *
 * react-native-svg's XML parser does not decode XML entities, so escaping
 * apostrophes/quotes/ampersands would show the entities literally in the
 * preview. CDATA keeps the text exactly as written while staying valid XML.
 */
export function toSvgText(value: string): string {
  const safe = value.replace(/]]>/g, "]]]]><![CDATA[>");
  return `<![CDATA[${safe}]]>`;
}
