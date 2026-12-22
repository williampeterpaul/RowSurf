const outputDefault = 1000;

const charsPerToken = 4;

export const estimate = (
  parts: (string | undefined)[],
  output: number = outputDefault
): number => {
  let total = output;
  for (const part of parts)
    if (part) total += Math.ceil(part.length / charsPerToken);
  return total;
};
