// El paquete 'server-only' es un marcador de React que no publica tipos.
// En el bundle de servidor resuelve a un módulo vacío; en un Client Component
// lanza en tiempo de build. Esta declaración es solo para el type-checker.
declare module 'server-only';
