// A static demo has no persistence service. Do not offer writes or poll its origin.
export const demoOnly = import.meta.env.MODE === 'demo'
