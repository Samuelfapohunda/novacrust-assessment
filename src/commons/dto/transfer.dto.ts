import { IsUUID, IsNumber, IsPositive, IsOptional, IsString } from 'class-validator';

export class TransferDto {
    @IsUUID()
    fromWalletId: string;

    @IsUUID()
    toWalletId: string;

    @IsNumber()
    @IsPositive({ message: 'Amount must be a positive number' })
    amount: number;

    @IsOptional()
    @IsString()
    idempotencyKey?: string;
}
