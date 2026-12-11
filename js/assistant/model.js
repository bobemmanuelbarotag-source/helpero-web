import { conceptsIn } from "./vocabulary.js";

// Similarity thresholds tuned on development questions only. Scores are not probabilities.
export const thresholds = Object.freeze({
  score: 0.33, margin: 0.16, agreeing: 2, wordCoverage: 0.35, characterWeight: 0.30, neighbors: 5, conceptWeight: 0.25,
});

export function normalize(text) {
  return text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
}

function getFeatures(text) {
  const words = normalize(text).split(" ").filter(Boolean);
  const wordFeatures = [];
  const characterFeatures = [];
  for (const [index, word] of words.entries()) {
    wordFeatures.push(word);
    if (index) wordFeatures.push(words[index - 1] + " " + word);

    // Fragments within words match related forms such as "requested" and "requests".
    if (word.length < 4) continue;
    const padded = "^" + word + "$";
    for (const length of [3, 4]) {
      for (let offset = 0; offset + length <= padded.length; offset++) {
        characterFeatures.push(padded.slice(offset, offset + length));
      }
    }
  }
  return { words, wordFeatures, characterFeatures, concepts: conceptsIn(words.join(" ")) };
}

function idf(documents) {
  const frequencies = new Map();
  for (const document of documents) {
    for (const feature of new Set(document)) {
      frequencies.set(feature, (frequencies.get(feature) ?? 0) + 1);
    }
  }
  return new Map([...frequencies].map(([feature, frequency]) => [
    feature, 1 + Math.log((1 + documents.length) / (1 + frequency)),
  ]));
}

function vectorize(features, weights) {
  const vector = new Map();
  for (const feature of features) {
    if (weights.has(feature)) vector.set(feature, (vector.get(feature) ?? 0) + weights.get(feature));
  }
  const length = Math.hypot(...vector.values());
  for (const [feature, value] of vector) vector.set(feature, value / length);
  return vector;
}

function vectors(features, weights) {
  return {
    words: vectorize(features.wordFeatures, weights.words),
    characters: vectorize(features.characterFeatures, weights.characters),
    concepts: vectorize(features.concepts, weights.concepts),
  };
}

export function fit(examples) {
  const features = examples.map(({ text }) => getFeatures(text));
  const weights = {
    words: idf(features.map(item => item.wordFeatures)),
    characters: idf(features.map(item => item.characterFeatures)),
    concepts: idf(features.map(item => item.concepts)),
  };
  const documents = examples.map(({ label }, index) => ({
    label, ...vectors(features[index], weights),
  }));
  return { weights, documents };
}

function cosine(left, right) {
  let score = 0;
  for (const [feature, value] of left) score += value * (right.get(feature) ?? 0);
  return score;
}

export function compare(model, text) {
  const features = getFeatures(text);
  const query = vectors(features, model.weights);
  const knownWords = features.words.filter(word => model.weights.words.has(word)).length;
  const coverage = features.words.length ? knownWords / features.words.length : 0;
  return {
    coverage,
    hasConcepts: query.concepts.size > 0,
    scores: model.documents.map(document => ({
      label: document.label,
      words: cosine(query.words, document.words),
      characters: cosine(query.characters, document.characters),
      concepts: cosine(query.concepts, document.concepts),
    })),
  };
}

export function classify({ coverage, hasConcepts, scores }, limits = thresholds) {
  const characterWeight = limits.characterWeight ?? thresholds.characterWeight;
  const voteSize = limits.neighbors ?? thresholds.neighbors;
  const conceptWeight = hasConcepts ? (limits.conceptWeight ?? thresholds.conceptWeight) : 0;
  const neighbors = scores.map(({ label, words, characters, concepts }) => {
    const textScore = (1 - characterWeight) * words + characterWeight * characters;
    return { label, score: (1 - conceptWeight) * textScore + conceptWeight * concepts };
  }).filter(neighbor => neighbor.score > 0).sort((a, b) => b.score - a.score).slice(0, voteSize);
  if (!neighbors.length) return { label: null, score: 0, margin: 0, coverage };

  const votes = new Map();
  let total = 0;
  for (const { label, score } of neighbors) {
    const vote = votes.get(label) ?? { label, weight: 0, strongest: 0, count: 0 };
    vote.weight += score;
    vote.strongest = Math.max(vote.strongest, score);
    vote.count++;
    total += score;
    votes.set(label, vote);
  }
  const [winner, runnerUp] = [...votes.values()].sort((a, b) => b.weight - a.weight);
  const score = winner.strongest;
  const margin = (winner.weight - (runnerUp?.weight ?? 0)) / total;
  const accepted = margin > 1e-12 && margin >= limits.margin &&
    score >= limits.score && winner.count >= limits.agreeing && coverage >= limits.wordCoverage;
  return { label: accepted ? winner.label : null, score, margin, coverage };
}

export function predict(model, text, limits = thresholds) {
  return classify(compare(model, text), limits);
}

