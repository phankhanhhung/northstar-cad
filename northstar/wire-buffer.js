// Inlined into the generated CAD bindings. The renderer exposes the byte
// count only within the allocation of a retained packed wire arena. This
// buffer is populated by GPU copies and patched in place between draws.
export function cadWireBufferUsage(gl, target, size, usage, engine) {
  if (target !== gl.ARRAY_BUFFER || usage !== gl.DYNAMIC_DRAW ||
      typeof gl.STATIC_COPY !== 'number' || typeof size !== 'number' || size < 1048576) return usage

  // Small UI allocations never need to cross back into WASM. wgpu 29
  // appends one extra word on this backend. Never change the requested size.
  const marked = engine?.northstar_wire_buffer_bytes?.()
  return marked > 0 && (size === marked || size === marked + 4) ? gl.STATIC_COPY : usage
}
