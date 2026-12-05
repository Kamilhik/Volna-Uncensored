.class public final Lorg/pulse/fckcensor/NativeBridge;
.super Ljava/lang/Object;

# Version-specific adapter for Yandex Music 24026582. No encrypted file is decoded.
.method public static stream(Ljava/lang/String;)Ljava/lang/Object;
    .locals 10
    new-instance v0, Ly2e;
    sget-object v1, Lgtq;->d:Lgtq;
    invoke-static {p0}, Lorg/pulse/fckcensor/NativeBridge;->codec(Ljava/lang/String;)Ldo5;
    move-result-object v2
    const/16 v3, 0x140
    sget-object v4, Lbwc;->a:Lbwc;
    move-object v5, p0
    const/4 v6, 0x0
    invoke-static {p0}, Ljava/util/Collections;->singletonList(Ljava/lang/Object;)Ljava/util/List;
    move-result-object v7
    const/4 v8, 0x0
    invoke-direct/range {v0 .. v8}, Ly2e;-><init>(Lgtq;Ldo5;ILb28;Ljava/lang/String;ZLjava/util/List;Ld4j;)V
    new-instance v9, Ler7;
    invoke-direct {v9, v0}, Ler7;-><init>(Ljava/lang/Object;)V
    return-object v9
.end method

.method public static cast(Ljava/lang/String;)Ljava/lang/Object;
    .locals 6
    new-instance v0, Lmxb;
    invoke-static {p0}, Lorg/pulse/fckcensor/NativeBridge;->codec(Ljava/lang/String;)Ldo5;
    move-result-object v1
    const/16 v2, 0x140
    move-object v3, p0
    sget-object v4, Lbi7;->a:Lbi7;
    sget-object v5, Ljava/lang/Boolean;->FALSE:Ljava/lang/Boolean;
    invoke-direct/range {v0 .. v5}, Lmxb;-><init>(Ldo5;ILjava/lang/String;Lbi7;Ljava/lang/Boolean;)V
    invoke-static {v0}, Ljava/util/Collections;->singletonList(Ljava/lang/Object;)Ljava/util/List;
    move-result-object v0
    return-object v0
.end method

.method private static codec(Ljava/lang/String;)Ldo5;
    .locals 2
    invoke-static {p0}, Lorg/pulse/fckcensor/Catalog;->codecForUrl(Ljava/lang/String;)Ljava/lang/String;
    move-result-object v0
    const-string v1, "flac"
    invoke-virtual {v1, v0}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z
    move-result v1
    if-eqz v1, :pulse_aac
    sget-object v0, Ldo5;->g:Ldo5;
    return-object v0
    :pulse_aac
    const-string v1, "aac"
    invoke-virtual {v1, v0}, Ljava/lang/String;->equals(Ljava/lang/Object;)Z
    move-result v1
    if-eqz v1, :pulse_mp3
    sget-object v0, Ldo5;->f:Ldo5;
    return-object v0
    :pulse_mp3
    sget-object v0, Ldo5;->e:Ldo5;
    return-object v0
.end method
