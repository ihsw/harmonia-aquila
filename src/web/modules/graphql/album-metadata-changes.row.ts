import { Field, Int, ObjectType } from '@nestjs/graphql'

/** Planned tag changes for one organized audio file; release pairs appear only when touched. */
@ObjectType()
export class AlbumMetadataChangesRow {
  @Field(() => String)
  public album!: string

  @Field(() => [String], { nullable: true })
  public albumartists?: string[]

  @Field(() => String)
  public artist!: string

  @Field(() => String, { nullable: true })
  public barcode?: string

  @Field(() => String, { nullable: true })
  public catalogNumber?: string

  @Field(() => String, { nullable: true })
  public comment?: string

  @Field(() => Int, { nullable: true })
  public discNumber?: number

  @Field(() => Int, { nullable: true })
  public discTotal?: number

  @Field(() => String, { nullable: true })
  public label?: string

  @Field(() => [String], { nullable: true })
  public newAlbumartists?: string[]

  @Field(() => [String], { nullable: true })
  public newArtists?: string[]

  @Field(() => String, { nullable: true })
  public newBarcode?: string

  @Field(() => String, { nullable: true })
  public newCatalogNumber?: string

  @Field(() => String, { nullable: true })
  public newComment?: string

  @Field(() => Int, { nullable: true })
  public newDiscNumber?: number

  @Field(() => Int, { nullable: true })
  public newDiscTotal?: number

  @Field(() => String, { nullable: true })
  public newAlbum?: string

  @Field(() => String, { nullable: true })
  public newLabel?: string

  @Field(() => [String], { nullable: true })
  public newProducers?: string[]

  @Field(() => String, { nullable: true })
  public newTitle?: string

  @Field(() => Int, { nullable: true })
  public newTrackNumber?: number

  @Field(() => Int, { nullable: true })
  public newYear?: number

  @Field(() => [String], { nullable: true })
  public producers?: string[]

  @Field(() => String)
  public title!: string

  @Field(() => String, { nullable: true })
  public trackNumber?: string

  @Field(() => Int, { nullable: true })
  public year?: number
}
