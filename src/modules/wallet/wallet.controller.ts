import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    HttpCode,
    HttpStatus,
    ValidationPipe,
} from '@nestjs/common';
import { WalletService } from './wallet.service';
import { CreateWalletDto } from '../../commons/dto/create-wallet.dto';
import { FundWalletDto } from '../../commons/dto/fund-wallet.dto';
import { TransferDto } from '../../commons/dto/transfer.dto';

@Controller('wallets')
export class WalletController {
    constructor(private readonly walletService: WalletService) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    createWallet(@Body(ValidationPipe) createWalletDto: CreateWalletDto) {
        return this.walletService.createWallet(createWalletDto);
    }

    @Post(':id/fund')
    @HttpCode(HttpStatus.OK)
    fundWallet(
        @Param('id') id: string,
        @Body(ValidationPipe) fundWalletDto: FundWalletDto,
    ) {
        return this.walletService.fundWallet(id, fundWalletDto);
    }

    @Post('transfer')
    @HttpCode(HttpStatus.OK)
    transfer(@Body(ValidationPipe) transferDto: TransferDto) {
        return this.walletService.transfer(transferDto);
    }

    @Get(':id')
    @HttpCode(HttpStatus.OK)
    getWallet(@Param('id') id: string) {
        return this.walletService.getWallet(id);
    }

    @Get()
    @HttpCode(HttpStatus.OK)
    getAllWallets() {
        return this.walletService.getAllWallets();
    }
}
