// El orden en que se muestran los ejemplos de cada ficha.
export const lenguajes = ["Java", "C#", "PHP", "TypeScript"] as const;
export type Lenguaje = typeof lenguajes[number];
