import { IsBoolean, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';

/** The AI settings form, for saving and for testing. */
export class SystemAiSettingsRequest {
  @IsString()
  @MaxLength(40)
  provider!: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  baseUrl?: string | null;

  @IsString()
  @MaxLength(200)
  model!: string;

  /** A new key; empty or "__keep__" keeps the saved one. */
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  apiKey?: string | null;
}

/** The provider on screen, to list its models: no model yet. */
export class SystemAiModelsRequest {
  @IsString()
  @MaxLength(40)
  provider!: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  baseUrl?: string | null;

  /** A new key; empty or "__keep__" uses the saved one, when it belongs to this provider and address. */
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  apiKey?: string | null;
}

/** A model, to look up or remove its price. */
export class AiModelKeyRequest {
  @IsString()
  @MaxLength(40)
  provider!: string;

  @IsString()
  @MaxLength(200)
  model!: string;
}

/** A model's price, USD per million tokens. Without cache prices, cached tokens cost the input price. */
export class AiModelPriceRequest extends AiModelKeyRequest {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  input!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  output!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @IsOptional()
  cacheRead?: number | null;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @IsOptional()
  cacheWrite?: number | null;
}

/** Whether published AI prices are refreshed daily. */
export class AiPriceCatalogRequest {
  @IsBoolean()
  autoRefresh!: boolean;
}

/** The price list in Administration: `?provider=&q=&sort=&order=&page=&limit=`. */
export class AiPriceListRequest extends PaginationDto {
  @IsString()
  @IsOptional()
  @MaxLength(40)
  provider?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  q?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  sort?: string;

  @IsString()
  @IsOptional()
  @MaxLength(4)
  order?: string;
}
