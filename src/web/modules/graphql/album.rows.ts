/* eslint-disable max-classes-per-file -- GraphQL result declarations form one API contract. */
import { Field, ObjectType } from '@nestjs/graphql'

import { AlbumMetadataChangesRow } from './album-metadata-changes.row.js'

@ObjectType()
export class AlbumSummaryRow {
  @Field(() => String)
  public album!: string

  @Field(() => String)
  public albumartist!: string

  @Field(() => String)
  public artist!: string

  @Field(() => String)
  public barcode!: string

  @Field(() => String)
  public bitDepth!: string

  @Field(() => String)
  public bitrate!: string

  @Field(() => String)
  public catalogNumber!: string

  @Field(() => String)
  public comment!: string

  @Field(() => String)
  public discNumber!: string

  @Field(() => String)
  public discTotal!: string

  @Field(() => String)
  public duration!: string

  @Field(() => String)
  public filename!: string

  @Field(() => String)
  public grouping!: string

  @Field(() => String)
  public label!: string

  @Field(() => String)
  public originalalbum!: string

  @Field(() => String)
  public publisher!: string

  @Field(() => String)
  public sampleRate!: string

  @Field(() => String)
  public subtitle!: string

  @Field(() => String)
  public title!: string

  @Field(() => String)
  public year!: string
}

@ObjectType()
export class AlbumValidationRow {
  @Field(() => String)
  public album!: string

  @Field(() => String)
  public artistFilename!: string

  @Field(() => String)
  public artistFilenameStrategy!: string

  @Field(() => String)
  public destination!: string

  @Field(() => String)
  public discNumber!: string

  @Field(() => String)
  public discTotal!: string

  @Field(() => String)
  public filename!: string

  @Field(() => [String])
  public issues!: string[]

  @Field(() => String)
  public status!: string

  @Field(() => String)
  public titleFilename!: string

  @Field(() => String)
  public titleFilenameStrategy!: string

  @Field(() => String)
  public trackNumber!: string
}

@ObjectType()
export class AlbumOrganizeFilesRow {
  @Field(() => String)
  public action!: string

  @Field(() => String, { nullable: true })
  public album?: string

  @Field(() => String, { nullable: true })
  public artistFilename?: string

  @Field(() => String, { nullable: true })
  public artistFilenameStrategy?: string

  @Field(() => String)
  public destination!: string

  @Field(() => String, { nullable: true })
  public discNumber?: string

  @Field(() => String, { nullable: true })
  public discTotal?: string

  @Field(() => String)
  public fileType!: string

  @Field(() => String)
  public filename!: string

  @Field(() => String, { nullable: true })
  public sourceDirectory?: string

  @Field(() => AlbumMetadataChangesRow, { nullable: true })
  public tagChanges?: AlbumMetadataChangesRow

  @Field(() => String, { nullable: true })
  public titleFilename?: string

  @Field(() => String, { nullable: true })
  public titleFilenameStrategy?: string

  @Field(() => String, { nullable: true })
  public trackNumber?: string
}
