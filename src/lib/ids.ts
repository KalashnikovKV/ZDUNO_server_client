/**
 * An id as the API makes them (UUID). A page checks the ids in its address before it asks for
 * anything: a mistyped link then says "not found" at once and never becomes some other request.
 */
export const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
