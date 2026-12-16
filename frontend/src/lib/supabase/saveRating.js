// Keep the existing ten-point database key so deployed databases stay compatible.
export async function saveRating(client, userId, entityId, score, date, review) {
  const ratings = client.from("user_ratings");
  const mine = query => query.eq("user_id", userId).eq("entity_id", entityId);
  if (!score) {
    const { error } = await mine(ratings.delete());
    if (error) throw error;
    return null;
  }

  const { data: rows, error: readError } = await mine(ratings.select("id, rating_type"));
  if (readError) throw readError;
  const values = {
    user_id: userId, entity_id: entityId, score, listened_date: date,
    rating_type: "stars", is_public: true,
    ...(review !== undefined && { review }),
  };
  // Convert a legacy row in place to preserve the journal's rating_id.
  const legacy = rows.find(row => row.rating_type === "score");
  const query = legacy && rows.length === 1
    ? ratings.update(values).eq("id", legacy.id)
    : ratings.upsert(values, { onConflict: "user_id,entity_id,rating_type" });
  const { data, error } = await query.select("id").single();
  if (error) throw error;
  if (legacy && legacy.id !== data.id) {
    const { error: linkError } = await client.from("journals")
      .update({ rating_id: data.id }).eq("user_id", userId).eq("rating_id", legacy.id);
    if (linkError) throw linkError;
    const { error: deleteError } = await ratings.delete().eq("id", legacy.id);
    if (deleteError) throw deleteError;
  }
  return data.id;
}
