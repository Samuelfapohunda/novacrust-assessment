import { IsOptional, IsString, IsIn } from 'class-validator';

export class CreateWalletDto {
    @IsOptional()
    @IsString()
    @IsIn(['USD'])
    currency?: string = 'USD';
}
